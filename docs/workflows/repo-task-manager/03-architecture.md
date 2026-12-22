# Technical Specification Document (TSD) & Architecture: `repo-task-manager`

- **Version**: `1.0`
- **Based On**: [01-discovery-log.md](./01-discovery-log.md), [02-spec.md](./02-spec.md)
- **Has UI**: `yes`

## TSD Index (`TS-*`)

| ID | Technical Component / Decision | Layer | Status | Refs |
|---|---|---|---|---|
| `TS-01` | Unified Electron Main Process Architecture & `electron-vite` Monorepo Layout | `core` | `ACTIVE` | `D-022`, `D-023`, `FR-18`, `BR-15`, `BR-16` |
| `TS-02` | SQLite Persistence Schema (WAL Mode, NanoID Keys, 9 Tables incl. `milestone_workflow_stages`, Migration v2) | `be` | `ACTIVE` | `D-014`, `D-017`, `D-018`, `D-030`, `D-031`, `FR-06`, `FR-07`, `FR-08`, `BR-02`, `BR-07`, `BR-10` |
| `TS-03` | Async Read-Only Lazy Auto-Scanner, 3-Category Folder Mapper (`WorkSpace`/`docs`/`Custom` + External/Root Overrides) & Markdown Checklist Parser | `be` | `ACTIVE` | `D-004`, `D-005`, `D-015`, `D-016`, `D-019`, `D-020`, `D-032`, `FR-03`, `FR-04`, `FR-05`, `BR-03`, `BR-04`, `BR-05`, `BR-06`, `BR-11` |
| `TS-04` | Embedded Local HTTP REST API (`Hono` on `127.0.0.1:43123`, incl. Milestone Workflow Override Routes) & Zod Validation Contracts | `be` | `ACTIVE` | `D-015`, `D-023`, `D-025`, `D-026`, `D-031`, `FR-14`, `BR-09`, `BR-15` |
| `TS-05` | Electron Preload `contextBridge` API & Real-Time Event Bus (`rtm:data-changed`) | `core` | `ACTIVE` | `D-022`, `D-023`, `FR-01`, `FR-14`, `BR-15` |
| `TS-06` | Embedded PTY Terminal Service (`node-pty` + `xterm.js`), `agy -i` Flag, Effective Stage Lookup, Per-Repo Lock & `RTM_*` Env Injection | `core` | `ACTIVE` | `D-024`, `D-025`, `D-026`, `D-031`, `FR-09`, `FR-10`, `BR-13` |
| `TS-07` | Duplicated Workflow Skill Bundle (`skills/rtm-workflow/`) & HTTP Stage Completion Callback | `core` | `ACTIVE` | `D-024`, `D-026`, `D-027`, `FR-08`, `FR-10`, `BR-12` |
| `TS-08` | Local Git CLI Service (`/usr/bin/git`), Most-Specific `target_path` Matcher & Isolated Selective Commit | `be` | `ACTIVE` | `D-007`, `D-024`, `D-025`, `D-028`, `FR-15`, `FR-16`, `BR-14`, `BR-15` |
| `TS-09` | 3-Layer Warm Minimalist Design Token System (Muted Teal, Light-Only, Theme-Matched Light Terminal) | `fe` | `ACTIVE` | `D-022`, `FR-02`, `FR-13` |
| `TS-10` | 3-Tier React Component Architecture (`ui/` / `shared/` / `features/`), TanStack Query & 4-State Coverage | `fe` | `ACTIVE` | `D-022`, `FR-02`, `FR-11`, `FR-12`, `FR-13`, `BR-08` |
| `TS-11` | Security Hardening, Domain Error Handling Matrix & NFR Observability | `core` | `ACTIVE` | `D-020`, `D-023`, `BR-11`, `BR-15`, `BR-16` |
| `TS-12` | Linux AppImage Packaging (`electron-builder`) & Windows Agent Porting Deliverable | `core` | `ACTIVE` | `D-022`, `D-030`, `FR-17`, `FR-18`, `BR-16` |

---

## 1. Architecture Approach, Trade-offs & System Diagram (`TS-01`)

- **Chosen Approach**: **Option A — Unified Electron Main Process + Shared Service Layer** built with `electron-vite`.
- **Why**:
  - **Single SQLite Owner**: Only Electron's Main Process opens `~/.config/repo-task-manager/data.db` (`better-sqlite3` in WAL mode), eliminating cross-process `SQLITE_BUSY` contention and child-daemon orphan lifecycle complexity.
  - **Dual Transport over One Service Layer**: Both the embedded `Hono` Local HTTP REST API (`127.0.0.1:43123`) and Electron IPC handlers delegate to the exact same TypeScript domain services (`RepoService`, `ScannerService`, `MilestoneService`, `TaskService`, `WorkflowService`, `PtyService`, `GitService`, `SettingsService`).
  - **Non-Blocking Main Process**: All disk walks (`fs.promises`), Git executions (`child_process.execFile`), and PTY streams (`node-pty`) execute asynchronously; only indexed SQLite statements run synchronously (`< 2 ms`), easily hitting the `≤ 3 s` startup and `≤ 2 s` Lazy-Scan budgets (`BR-16`).
  - **YAGNI & Packaging Simplicity**: Bundling native modules (`better-sqlite3`, `node-pty`) into a single Linux AppImage via `electron-builder` avoids multi-runtime packaging friction.

```mermaid
flowchart LR
    subgraph Renderer["Electron Renderer (React + Vite + TS)"]
        UI["3-Tier Components (ui / shared / features)"]
        TQ["TanStack Query Cache"]
        XTerm["xterm.js Terminal Panel"]
        UI <--> TQ
    end

    Preload["Preload Bridge (contextIsolation: true)"]

    subgraph Main["Electron Main Process (Node.js + TS)"]
        IPC["IPC Handlers & Native Dialog"]
        HTTP["Local HTTP REST API (Hono @ 127.0.0.1:43123)"]
        Bus["Internal Event Bus (rtm:data-changed)"]
        Services["Domain Services (Repo / Scanner / Milestone / Task / Workflow / Git / Pty / Settings)"]
        DB[("SQLite (better-sqlite3 WAL)\n~/.config/repo-task-manager/data.db")]

        IPC --> Services
        HTTP --> Services
        Services --> DB
        Services --> Bus
        Bus --> IPC
    end

    subgraph LocalOS["Local Linux Environment"]
        FS["User Repo Filesystem (Read-Only Scan)"]
        Git["/usr/bin/git (status / diff / isolated commit)"]
        PTY["node-pty -> AI CLI (agy + skills/rtm-workflow)"]
    end

    TQ <-->|"IPC / HTTP"| Preload
    XTerm <-->|"pty:data / pty:input"| Preload
    Preload <--> IPC
    Services -->|"fs.promises (read-only)"| FS
    Services -->|"execFile (no shell)"| Git
    Services <-->|"PTY stream + RTM_* env"| PTY
    PTY -->|"HTTP PATCH & /complete callback"| HTTP
```

---

## 2. Stack & Codebase Conventions (`TS-01`, `TS-10`)

- **Stack**:
  - **Desktop & Bundler**: Electron `33+`, `electron-vite`, `electron-builder` (Linux `AppImage`)
  - **Frontend (`src/`)**: React `19` (or `18.3+`), TypeScript (strict), Tailwind CSS + CSS Custom Properties (`tokens.css`), `lucide-react`, `@tanstack/react-query`, `@dnd-kit/core` + `@dnd-kit/sortable` (Board drag-and-drop), `xterm` (`@xterm/xterm` + `@xterm/addon-fit`), `zod`
  - **Backend / Main (`electron/main/`)**: Node.js `20+`, TypeScript (strict), `hono` + `@hono/node-server`, `better-sqlite3`, `nanoid`, `node-pty`, `zod`
  - **Testing & Quality**: `vitest` (unit + integration), `@testing-library/react` (component tests), `eslint`, `tsc --noEmit`, `validate-tokens.cjs`
- **Active Adapters**: `REACT_COMPONENT_SOP` (`/home/jepoy/.gemini/REACT_COMPONENT_SOP.md`), `3-Layer Design Token Architecture` (`/home/jepoy/.gemini/design-system/01-TOKEN-ARCHITECTURE.md`).
- **Folder Layout**:
  ```text
  Task-Management/
  ├── assets/
  │   └── design-tokens.json             # Single source of truth for 3-layer tokens
  ├── docs/
  │   ├── WINDOWS_PORTING_GUIDE.md       # Post-dev agent porting guide (TS-12)
  │   └── workflows/repo-task-manager/   # Workflow artifacts & FigCraft mockup
  ├── skills/
  │   └── rtm-workflow/                  # Duplicated 8-stage workflow skills (TS-07)
  ├── electron/
  │   ├── main/
  │   │   ├── index.ts                   # App lifecycle, BrowserWindow, startup
  │   │   ├── db/
  │   │   │   ├── connection.ts          # SQLite WAL init (~/.config/repo-task-manager/data.db)
  │   │   │   ├── migrations.ts          # Versioned forward SQL migrations
  │   │   │   └── seeds.ts               # Default 8 workflow_stages + default app_settings
  │   │   ├── services/                  # Repo, Scanner, Milestone, Task, Workflow, Pty, Git, Settings
  │   │   ├── api/                       # Hono REST server + Zod route validators
  │   │   ├── ipc/                       # ipcMain handlers + EventBus -> webContents push
  │   │   └── utils/                     # path normalizer, markdown parser, git diff parser
  │   └── preload/
  │       └── index.ts                   # Typed contextBridge window.rtm API
  ├── shared/
  │   └── contracts/                     # Shared TypeScript types & Zod schemas (main <-> renderer)
  ├── src/
  │   ├── styles/
  │   │   ├── tokens.css                 # Generated 3-layer CSS custom properties
  │   │   └── globals.css                # Tailwind + font imports + base styles
  │   ├── components/
  │   │   ├── ui/                        # Tier 1 primitives (zero API calls, <= 250 lines, @example)
  │   │   └── shared/                    # Tier 2 composites (7 core archetypes, zero API calls)
  │   ├── features/
  │   │   ├── repositories/              # Sidebar repo list, Add/Edit/Mapping modals
  │   │   ├── milestones/                # Milestone list, detail shell, Workflow Stages panel
  │   │   ├── board/                     # 3-column Kanban Board, TaskCard, TaskFormModal, filters
  │   │   ├── explorer/                  # 5-category + Custom Folder Explorer & file preview
  │   │   ├── terminal/                  # Embedded xterm.js panel & session controls
  │   │   ├── git-review/                # MR-style diff viewer, task index list, selective commit
  │   │   └── settings/                  # CLI path, API port, configurable workflow_stages CRUD
  │   ├── hooks/                         # Headless reusable hooks (useIpcSync, useDebounce, etc.)
  │   ├── lib/                           # API/IPC client wrapper, queryClient
  │   └── pages/                         # Thin route orchestrators
  └── tests/
      ├── unit/                          # Scanner, Markdown parser, Git diff matcher, Git commit isolation
      └── integration/                   # SQLite services, Hono REST API, IPC event propagation
  ```
- **Response & Error Wrapper Convention**:
  - REST API success: `{ "data": <payload>, "meta"?: { ... } }`
  - REST API error: `{ "error": { "code": "<DOMAIN_CODE>", "message": "<human readable>", "details"?: ... } }`
  - IPC handlers return typed `{ ok: true, data } | { ok: false, error: { code, message, details? } }` so Renderer handles errors consistently without uncaught IPC serialization stack dumps.

---

## 3. Data & Persistence Design (`TS-02`)

- **Database Path**: `path.join(app.getPath('userData'), 'data.db')` — resolves on Linux to `~/.config/repo-task-manager/data.db` (`D-030`, `BR-16`).
- **SQLite Pragmas**: `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`.
- **Primary Keys**: Every entity uses **21-character NanoID** (`TEXT PRIMARY KEY`).
- **Migration Strategy**: Lightweight versioned SQL migration runner tracked in `schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)` executed synchronously at Main Process boot before opening the window.

### Tables & Constraints (8 Tables)

```sql
-- 1. Registered local repositories
CREATE TABLE repositories (
  id TEXT PRIMARY KEY,                          -- NanoID
  name TEXT NOT NULL,
  root_path TEXT NOT NULL UNIQUE,               -- Normalized absolute directory path
  is_path_missing INTEGER NOT NULL DEFAULT 0,   -- 1 when root_path missing on disk
  last_scanned_at TEXT,                         -- ISO-8601 UTC timestamp
  last_scan_skipped_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 2. Folder category mappings (5 defaults + Custom per repo)
CREATE TABLE folder_mappings (
  id TEXT PRIMARY KEY,                          -- NanoID
  repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('assets','workflows','documentation','code_repo','agents','custom')),
  label TEXT NOT NULL,                          -- Display name (e.g., '.agents' or custom label)
  relative_path TEXT NOT NULL,                  -- Path relative to root_path
  is_auto_detected INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(repository_id, category, relative_path)
);

-- 3. Milestones (Features: Workflow vs Quick/Fix + default 'General')
CREATE TABLE milestones (
  id TEXT PRIMARY KEY,                          -- NanoID
  repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,                           -- Kebab-case; matches docs/workflows/<slug>/
  milestone_type TEXT NOT NULL CHECK (milestone_type IN ('workflow','quick')),
  description TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,        -- 1 for fallback 'General' milestone
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(repository_id, slug)
);

-- 4. Tasks (Atomic work items; SQLite is single source of truth)
CREATE TABLE tasks (
  id TEXT PRIMARY KEY,                          -- NanoID
  repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
  task_index TEXT,                              -- Optional display index e.g. 'T-01' or '#1'
  title TEXT NOT NULL CHECK (length(title) >= 1 AND length(title) <= 200),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','done')),
  task_type TEXT NOT NULL CHECK (task_type IN ('coding','non_coding')),
  target_path TEXT,                             -- Required for coding (relative or external absolute)
  folder_category TEXT CHECK (folder_category IS NULL OR folder_category IN ('assets','workflows','documentation','code_repo','agents','custom')),
  linked_files_json TEXT NOT NULL DEFAULT '[]', -- JSON string[] of linked explorer relative paths
  priority TEXT CHECK (priority IS NULL OR priority IN ('low','medium','high')),
  due_date TEXT,                                -- Optional ISO-8601 date
  source_kind TEXT NOT NULL DEFAULT 'manual' CHECK (source_kind IN ('manual','markdown_scan')),
  source_file TEXT,                             -- Relative path of .md file if scanned
  normalized_title TEXT,                        -- Lowercase trimmed title for dedup
  is_source_removed INTEGER NOT NULL DEFAULT 0, -- Badge 'Source removed'
  is_target_missing INTEGER NOT NULL DEFAULT 0, -- Badge 'Target path missing'
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_tasks_md_dedup
  ON tasks(repository_id, source_file, normalized_title)
  WHERE source_kind = 'markdown_scan';
CREATE INDEX idx_tasks_repo_status ON tasks(repository_id, status);
CREATE INDEX idx_tasks_milestone_status ON tasks(milestone_id, status);

-- 5. Cached repository files for read-only Folder Explorer (max 5,000 per repo)
CREATE TABLE repo_files_cache (
  id TEXT PRIMARY KEY,                          -- NanoID
  repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  category TEXT NOT NULL,                       -- Matched category or 'uncategorized'
  relative_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  is_directory INTEGER NOT NULL DEFAULT 0,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  depth INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_files_cache_repo_cat ON repo_files_cache(repository_id, category);

-- 6. Configurable Workflow Stages (seeded with 8 duplicated stages)
CREATE TABLE workflow_stages (
  id TEXT PRIMARY KEY,                          -- NanoID
  stage_key TEXT NOT NULL UNIQUE,               -- e.g. 'discover', 'business-flow', ...
  name TEXT NOT NULL,                           -- e.g. 'Discover'
  skill_command TEXT NOT NULL,                  -- e.g. '/rtm-discover {{slug}}'
  artifact_filename TEXT NOT NULL,              -- e.g. '01-discovery-log.md'
  sort_order INTEGER NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 7. Embedded PTY Workflow Sessions (callback tracking)
CREATE TABLE workflow_sessions (
  id TEXT PRIMARY KEY,                          -- NanoID (passed as RTM_SESSION_ID)
  repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL REFERENCES workflow_stages(id) ON DELETE CASCADE,
  cli_binary TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running','completed','failed','closed_manual')),
  exit_code INTEGER,
  started_at TEXT NOT NULL,
  ended_at TEXT
);

-- 8. Local Application Settings (key-value)
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,                         -- 'cli_binary_path', 'api_port'
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

- **Derived Milestone Progress (Computed in Query, Never Stored Stale)**:
  - `total_tasks = COUNT(tasks.id)`, `done_tasks = SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END)`, `progress_pct = total_tasks > 0 ? Math.round((done_tasks / total_tasks) * 100) : 0`, `derived_status = (total_tasks > 0 && done_tasks === total_tasks) ? 'completed' : 'active'` (`BR-07`).

---

## 4. Interface & API Contracts (`TS-03`, `TS-04`, `TS-05`, `TS-06`, `TS-07`, `TS-08`)

### 4.1 Local HTTP REST API (`http://127.0.0.1:43123/api`, configurable)

Used by both local AI Agents / duplicated skills and (optionally) debug tools; Renderer invokes the same services via typed IPC or localhost HTTP.

| Method & Endpoint | Request Body / Query (Zod) | Response `data` | Notes & Rules |
|---|---|---|---|
| `GET /api/health` | - | `{ status: "ok", port, dbPath }` | Readiness check for CLI/skills |
| `GET /api/repositories` | - | `RepositorySummary[]` | Includes task counts per repo |
| `POST /api/repositories` | `{ name?, root_path }` | `Repository` (`201`) | Validates existing dir & unique path; **no upfront scan** (`BR-02`, `BR-03`) |
| `PATCH /api/repositories/:id` | `{ name?, root_path? }` | `Repository` | Supports missing path recovery (`BR-11`) |
| `DELETE /api/repositories/:id` | - | `{ deleted: true }` | Hard delete cascade in SQLite only (`BR-10`) |
| `POST /api/repositories/:id/scan` | - | `ScanResult` | Per-repo lock (`BR-11`); read-only walk (`BR-04`, `BR-05`); SQLite wins (`BR-06`) |
| `GET /api/repositories/:id/mappings` | - | `FolderMapping[]` | 5 defaults + Custom |
| `PUT /api/repositories/:id/mappings` | `{ mappings: [...] }` | `FolderMapping[]` | Save manual overrides / Custom categories |
| `GET /api/repositories/:id/files` | `?category=&search=` | `CachedFile[]` | Reads `repo_files_cache` |
| `GET /api/milestones` | `?repository_id=` | `MilestoneWithProgress[]` | Includes `done_tasks`, `total_tasks`, `derived_status` |
| `POST /api/milestones` | `{ repository_id, title, slug?, milestone_type, description? }` | `MilestoneWithProgress` (`201`) | Auto kebab-case `slug` if omitted |
| `PATCH /api/milestones/:id` | `{ title?, slug?, milestone_type?, description? }` | `MilestoneWithProgress` | Unique `(repository_id, slug)` |
| `DELETE /api/milestones/:id` | - | `{ deleted: true }` | Cascade deletes tasks in SQLite |
| `GET /api/milestones/:id/stages` | - | `MilestoneStageStatus[]` | Checks `docs/workflows/<slug>/<artifact_filename>` on disk |
| `GET /api/tasks` | `?repository_id=&milestone_id=&status=&task_type=&search=` | `TaskWithRepoBadge[]` | Powers `"All Repositories"` (`< 100 ms`) & AI Agent task lookup |
| `POST /api/tasks` | `{ repository_id, milestone_id?, title, task_type, target_path?, folder_category?, description?, priority?, due_date?, linked_files? }` | `Task` (`201`) | Strict `target_path` disk check for `coding` (`BR-08`); default `"General"` milestone (`BR-07`) |
| `PATCH /api/tasks/:id` | `{ title?, status?, milestone_id?, target_path?, ... }` | `Task` | Re-validates `target_path` if `coding`; emits `rtm:data-changed` IPC push (`BF-05`) |
| `DELETE /api/tasks/:id` | - | `{ deleted: true }` | Hard delete in SQLite (`BR-10`) |
| `GET /api/workflow-stages` | - | `WorkflowStage[]` | Ordered by `sort_order` |
| `POST /api/workflow-stages` | `{ stage_key, name, skill_command, artifact_filename, is_enabled? }` | `WorkflowStage` (`201`) | Configurable stages (`FR-08`) |
| `PATCH /api/workflow-stages/:id` | Partial stage fields | `WorkflowStage` | Edit / enable-disable / reorder |
| `PUT /api/workflow-stages/reorder` | `{ ordered_ids: string[] }` | `WorkflowStage[]` | Atomic reorder transaction |
| `DELETE /api/workflow-stages/:id` | - | `{ deleted: true }` | Remove custom stage |
| `POST /api/workflow-sessions/:id/complete` | `{ summary?, artifacts? }` | `{ closed: true, scanResult }` | **Callback from duplicated skill**: gracefully terminates PTY, runs Lazy-Rescan, emits `rtm:workflow-completed` IPC event (`FR-10`) |
| `GET /api/milestones/:id/git-review` | - | `GitReviewResponse` | Groups by Git root (main repo + external coding repos), auto-matched tasks + task index + `"Unassigned Changes"` (`FR-15`) |
| `POST /api/milestones/:id/git-commit` | `{ git_root, files: string[], message, mark_task_ids_done?: string[] }` | `{ commitHash, committedFiles, updatedTaskIds }` | Isolated commit of **ONLY** `files` (`BR-14`); updates `mark_task_ids_done` only if explicitly provided (`BR-09`) |
| `GET /api/settings` | - | `{ cli_binary_path, api_port }` | Defaults: `/home/jepoy/.local/bin/agy`, `43123` |
| `PATCH /api/settings` | `{ cli_binary_path?, api_port? }` | `Settings` | Validates port `1024–65535` & warns if CLI binary not executable |

### 4.2 Electron Preload IPC Bridge (`window.rtm`, `TS-05`, `TS-06`)

Exposed strictly through `contextBridge.exposeInMainWorld('rtm', api)` with `contextIsolation: true` and `nodeIntegration: false`:
- `dialog.pickFolder(): Promise<string | null>` — native OS directory picker (`FR-01`).
- `dialog.pickPath(mode: 'file' | 'folder', defaultPath?: string): Promise<string | null>` — helper picker for Coding `target_path`.
- `pty.startWorkflowSession(req: { repositoryId, milestoneId, stageId }): Promise<Result<WorkflowSession>>` — enforces max 1 active PTY per `repositoryId` (`BR-13`), spawns CLI in `root_path` with injected `RTM_API_URL`, `RTM_REPO_ID`, `RTM_MILESTONE_ID`, `RTM_SESSION_ID`, `RTM_SLUG`.
- `pty.write(sessionId: string, data: string): void` & `pty.resize(sessionId: string, cols: number, rows: number): void`
- `pty.closeAndRescan(sessionId: string): Promise<Result<ScanResult>>` — manual fallback (`FR-10`).
- `pty.onData(cb)` / `pty.onExit(cb)` — streams PTY output & exit codes to `xterm.js`.
- `events.onDataChanged(cb: (event: DataChangedEvent) => void): () => void` — real-time TanStack Query cache invalidation whenever REST API or background rescan mutates SQLite (`BF-05`).

### 4.3 Scanner & Markdown Parser Algorithm (`TS-03`)
- **Folder Auto-Detection Aliases** (`D-006`):
  - `assets`: `assets`, `public/assets`, `media`, `static`
  - `workflows`: `workflows`, `workflow`, `.github/workflows`, `docs/workflows`
  - `documentation`: `docs`, `documentation`, `doc`, `notes`
  - `code_repo`: `src`, `app`, `code`, `packages`, `apps`
  - `agents` (display label `.agents`): `.agents`, `agents`, `.claude`, `.gemini`
- **Hard Bounds** (`BR-05`): Skip `.git`, `node_modules`, `dist`, `build`, `target`, `.next`, `__pycache__`, `.venv`, `vendor`; max depth `6`; max `.md` size `1,048,576` bytes (`1 MB`); max `5,000` file cache entries per repo.
- **Markdown Checklist Parsing**:
  - Regex: `/^\s*-\s*\[( |x|X)\]\s*(?:`?(T-\d{1,4})`?\s*[:\-–—]?\s*)?(.+)$/` — extracts checkbox state, optional `task_index` (e.g., `T-01`), and `title` (truncated safely to 200 chars for `normalized_title = title.trim().toLowerCase().replace(/\s+/g, ' ')`).
  - Milestone resolution (`D-018`): if `source_file` matches `docs/workflows/<slug>/...`, resolve/create Workflow Milestone `<slug>`; otherwise derive slug from parent folder or file basename.
  - SQLite-wins upsert (`BR-06`): insert only if `(repository_id, source_file, normalized_title)` does not exist; never overwrite existing task `status`; after scan, any previously scanned `markdown_scan` task from this repo whose key was not seen in the current scan is updated to `is_source_removed = 1` (never deleted).
  - Coding path health check (`BR-08`): for every `coding` task in the repo, resolve `target_path` (relative to `root_path` or absolute) and set `is_target_missing = fs.existsSync(resolved) ? 0 : 1`.

### 4.4 Isolated Git Diff Matching & Selective Commit Algorithm (`TS-08`)
- **Git Root Discovery**:
  - Check `git rev-parse --show-toplevel` on `repository.root_path`.
  - For each Coding Task in the Milestone with an external `target_path` outside `root_path`, check `git rev-parse --show-toplevel` on that path's directory and collect distinct Git roots.
- **Change Extraction** (always `execFile('/usr/bin/git', args, { cwd: gitRoot })` — zero shell interpolation):
  - `git status --porcelain=v1 -z -uall` to capture modified, deleted, renamed, and untracked files accurately even with spaces/UTF-8 paths.
  - Tracked diffs via `git diff HEAD -- <file>` (or `git diff -- <file>` on unborn `HEAD`); untracked files read read-only (capped at 512 KB preview) and formatted as unified `+` diff hunks.
- **Most-Specific `target_path` Matching (`BR-14`)**:
  - Normalize every changed file to its absolute path and every Milestone Coding Task's `target_path` to its absolute path.
  - A file matches a task if `fileAbs === taskTargetAbs` or `fileAbs.startsWith(taskTargetAbs + path.sep)`.
  - Tie-breaker: among all matching tasks, assign the file's primary diff ownership to the task with the **longest `taskTargetAbs`** (exact file > deeper subfolder > shallower folder), while still recording all matching `task_index` / task IDs in `affectedTaskIndices` so Kanselir sees every impacted task index (`D-028`). Unmatched files go to `"Unassigned Changes"`.
- **Isolated Selective Commit (`BR-14`, `BR-15`)**:
  - Validate `files.length > 0` and `message.trim().length > 0`.
  - Partition `files` into `untrackedSelected` and `trackedSelected`.
  - If `HEAD` exists:
    1. Run `git add -N -- <untrackedSelected>` (intent-to-add only — does not stage content into the main index).
    2. Run `git commit --only -m <message> -- <files>` (Git internally constructs a temp index from `HEAD`, stages ONLY `<files>`, runs Git hooks, commits, and leaves unrelated pre-staged files in the main index untouched).
    3. On error, run `git reset -- <untrackedSelected>` to cleanly restore untracked state and surface `stderr`.
  - If unborn `HEAD` (first commit in brand-new repo):
    1. Create a temporary `GIT_INDEX_FILE` path, run `git add -- <files>` with `env: { ...process.env, GIT_INDEX_FILE }`, `git commit -m <message>` with that `GIT_INDEX_FILE`, then sync the real index for committed files and delete the temp index file.

### 4.5 Duplicated Workflow Skills Bundle (`TS-07`)
- Located inside this repo at `skills/rtm-workflow/` (8 self-contained skill folders: `rtm-discover`, `rtm-business-flow`, `rtm-architect`, `rtm-mockup`, `rtm-project-task`, `rtm-build`, `rtm-verify`, `rtm-ship`) plus an install script (`scripts/install-rtm-skills.sh`) that symlinks/copies them into `~/.agents/skills/` without touching `/home/jepoy/.gemini/config/plugins/wf-pipeline/` (`BR-12`).
- Each duplicated skill instructs the agent to:
  1. Read `$RTM_API_URL`, `$RTM_MILESTONE_ID`, `$RTM_SESSION_ID`, `$RTM_SLUG` from environment.
  2. Execute the workflow stage inside the repository (`docs/workflows/$RTM_SLUG/...`).
  3. **Interactive Design Token & FigCraft Mockup Protocol (in `rtm-architect` & `rtm-mockup`)**:
     - For UI projects, `rtm-architect` MUST interactively present concrete base Design Token System options with real-world references and example palettes/typography/density, then drill down to refine specific token knobs (accent, theme mode, density/radius, typography, component-specific surface tokens) before locking `03-architecture.md`.
     - `rtm-mockup` MUST generate the visual mockup directly using **FigCraft** (`figcraft-cli` → native `.figcraft` design file + rendered PNG previews) applying the locked 3-Layer Design Tokens (`Primitive → Semantic → Component`).
  4. On completion, invoke `curl -sS -X POST "$RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete" -H "Content-Type: application/json" -d '{"status":"completed"}'` so Electron automatically closes the Embedded Terminal and triggers Lazy-Rescan (`FR-10`).

---

## 5. Auth, Security & Error Handling Matrix (`TS-11`)

- **Authentication / Authorization**: Intentionally none (`BR-01`, single-user local desktop app).
- **Security Hardening (`BR-15`)**:
  - Local HTTP server binds explicitly to `host: '127.0.0.1'` (never `0.0.0.0`).
  - Electron `BrowserWindow` enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on Renderer, and strict CSP (`default-src 'self'; connect-src 'self' http://127.0.0.1:*`).
  - Zero shell command string concatenation: Git uses `execFile('/usr/bin/git', argv)`; PTY spawns the configured binary with discrete argument array.
  - Filesystem scanner strictly uses read-only APIs (`fs.promises.readdir`, `stat`, `readFile`) and rejects symlink cycles outside `root_path`.

### Domain Error Matrix

| Domain Error Code | HTTP Status | Trigger Condition | Client / UI Behavior |
|---|---:|---|---|
| `VALIDATION_ERROR` | `400` | Invalid title (`<1` or `>200`), empty commit message, invalid port | Inline field error via `FormField` |
| `REPO_PATH_INVALID` | `400` | `root_path` does not exist or is not a directory | Inline error in Add/Edit Repo modal |
| `REPO_PATH_DUPLICATE` | `409` | `root_path` already registered in SQLite | Inline conflict message in Add Repo modal |
| `CODING_PATH_NOT_FOUND` | `400` | Coding task `target_path` does not exist on disk (`BR-08`) | Block Task submit + show resolved path hint |
| `REPO_PATH_MISSING` | `422` | Registered repo `root_path` deleted/moved during Lazy-Scan | Show non-destructive error banner + `"Edit Path"` button (`BR-11`) |
| `SCAN_IN_PROGRESS` | `409` | Concurrent scan triggered on same `repository_id` | Attach UI spinner to running scan; no duplicate work |
| `PTY_SESSION_ACTIVE` | `409` | Launching a 2nd terminal in a repo with active PTY (`BR-13`) | Toast warning + button to focus active terminal |
| `CLI_BINARY_NOT_FOUND` | `422` | Configured CLI binary (`agy`/custom) missing or not executable | Show inline error + link to Settings |
| `NOT_A_GIT_REPO` | `200` *(empty flag)* | `root_path` has no `.git` ancestor | Render calm empty state `"Bukan Git repository — Git Review nonaktif"` |
| `GIT_COMMIT_FAILED` | `422` | Git hook rejection or missing `git user.name/email` | Rollback intent-to-add, show raw `stderr` modal, preserve task statuses |
| `API_PORT_IN_USE` | Startup | Configured port `43123` already bound | Show startup warning banner with quick link to Settings port config |
| `NOT_FOUND` | `404` | Unknown NanoID for repo, milestone, task, stage, or session | Toast notification + refetch list |

---

## 6. Non-Functional Requirements & Observability (`TS-11`)

- **Performance Budgets (`BR-16`)**:
  - Electron cold startup → first interactive sidebar paint: **`≤ 3,000 ms`** (lazy-load `xterm.js` and diff highlighter chunks only when their tabs open).
  - Lazy Auto-Scan (`≤ 5,000` files, depth `6`, `.md ≤ 1 MB`): **`≤ 2,000 ms`** (single SQLite transaction for cache refresh & checklist upserts).
  - Board status transition (`PATCH`) and `"All Repositories"` query: **`< 100 ms`** (indexed SQLite + optimistic TanStack Query update).
- **Logging & Config**:
  - Structured JSON logs in Main Process written to `path.join(app.getPath('userData'), 'logs/app.log')` with rotation (max 5 MB).
  - Injected PTY environment variables (`TS-06`): `RTM_API_URL`, `RTM_REPO_ID`, `RTM_MILESTONE_ID`, `RTM_SESSION_ID`, `RTM_SLUG`.

---

## 7. UI, Design Tokens & Component Architecture (`TS-09`, `TS-10`)

### 7.1 Design Token Direction — **`TaskSelf`** (Warm Minimalist Workspace — Finalized via FigCraft Review)
- **App Brand Name**: **`TaskSelf`** *(plain bold typography in sidebar header; no square icon/letter badge and no subtitle clutter)*
- **Base Style**: System 3 — **Warm Minimalist Workspace** *(Notion / Attio / Things 3 / Craft aesthetic)*
- **Theme Mode**: **Light-Only** warm minimalist (including Embedded `xterm.js` terminal using the same warm light theme background `#FAF9F7` with `#1C1917` foreground and high-contrast light-mode ANSI colors)
- **Primary Accent**: **Muted Teal** (`#0F766E`, hover `#115E59`, active `#134E4A`, active stage highlight `#CCFBF1` with `#0F766E` border)
- **Density & Radius**: **Balanced-Airy** (`4px` base grid; `8px` radius on buttons/inputs, `10px–12px` radius on cards/modals)
- **Typography & Strict Monospace Discipline**: **`Plus Jakarta Sans`** for ALL UI text (headings, sidebar labels, breadcrumbs with **`>`** separator, task indices, priority labels, milestone types/statuses, counts); **`IBM Plex Mono`** STRICTLY for code, file paths, CLI commands, Git diffs, and `xterm.js` terminal output.
- **Minimalist Anti-Badge-Spam Rules (Locked in FigCraft Review `#1`–`#44`)**:
  - **No rounded pill boxes / background fills on metadata**: Milestone type (`Workflow` / `Quick/Fix` in `#1C1917`), Milestone status (`Active` / `Completed` colored text), Kanban card metadata (`T-07  Priority : High` — no `Kode`/`Non-Kode` label), sidebar missing path warning (`missing path!` red text), stage statuses (`Artifact Found`, `Ready`, `Not Started`), Settings `ON` indicator, and Git Review file/stat/unassigned labels all render as **clean plain text** (zero pill background/border/radius).
  - **Active Stage Accent Only**: Only the currently active Workflow Stage number (`05`) retains a filled badge, seated inside a deeper teal active row (`#CCFBF1` bg, `#0F766E` border).
  - **Clean Headers & Borders**: Omit noisy technical metadata banners/pills (no sidebar API status widget, no `Lazy-Scanned` / `SQLite Instant Query` / `xterm.js + node-pty` / CLI footer pills); Milestone detail shows `8/12 Done` + accomplish progress bar directly beneath the title; Milestone card footers use full `justify-between` with a subtle top divider; Git Diff Review cards & Commit Bar use crisp black borders (`#1C1917`); error/warning banners (`MissingRepoBanner`, `PartialSkipBanner`) use transparent/no fill with colored borders (`#B91C1C` / `#B45309`) and `#1C1917` body text (red heading on critical missing-path error).
- **3-Layer Token Hierarchy** (authored in `assets/design-tokens.json`, compiled to `src/styles/tokens.css`, validated via `validate-tokens.cjs`):
  - **Layer 1 — Primitive Tokens** *(never referenced directly in JSX/components)*:
    - Warm Neutrals: `--color-stone-50: #FAF9F7`, `--color-stone-100: #F2F0EC`, `--color-stone-200: #E5E2DC`, `--color-stone-300: #D6D2C9`, `--color-stone-500: #78716C`, `--color-stone-600: #57534E`, `--color-stone-900: #1C1917`
    - Brand Muted Teal: `--color-teal-50: #F0FDFA`, `--color-teal-100: #CCFBF1`, `--color-teal-600: #0D9488`, `--color-teal-700: #0F766E`, `--color-teal-800: #115E59`, `--color-teal-900: #134E4A`
    - Semantic Status & Diff: Sage Green (`#15803D` / `#F0FDF4`), Warm Ochre (`#B45309` / `#FFFBEB`), Crimson (`#B91C1C` / `#FEF2F2`), Info Slate (`#1D4ED8` / `#EFF6FF`)
    - Terminal Theme-Matched Light ANSI: `--color-terminal-bg: var(--color-stone-50)` (`#FAF9F7`), `--color-terminal-fg: var(--color-stone-900)` (`#1C1917`), ANSI Teal `#0F766E`, Green `#15803D`, Ochre `#B45309`, Crimson `#B91C1C`
    - Fonts: `--font-sans: "Plus Jakarta Sans", system-ui, sans-serif`, `--font-mono: "IBM Plex Mono", ui-monospace, monospace`
    - Radii: `--radius-control: 0.5rem` (`8px`), `--radius-card: 0.625rem` (`10px`), `--radius-modal: 0.75rem` (`12px`), `--radius-pill: 9999px`
  - **Layer 2 — Semantic Tokens**:
    - `--color-background: var(--color-stone-50)` (`#FAF9F7`)
    - `--color-sidebar: var(--color-stone-100)` (`#F2F0EC`)
    - `--color-card: var(--color-white)` (`#FFFFFF`)
    - `--color-foreground: var(--color-stone-900)` (`#1C1917`)
    - `--color-muted-foreground: var(--color-stone-600)` (`#57534E`)
    - `--color-border: var(--color-stone-200)` (`#E5E2DC`)
    - `--color-primary: var(--color-teal-700)` (`#0F766E`)
    - `--color-primary-hover: var(--color-teal-800)` (`#115E59`)
    - `--color-primary-subtle: var(--color-teal-50)` (`#F0FDFA`)
  - **Layer 3 — Component Tokens**:
    - `--button-bg`, `--button-hover-bg`, `--button-radius: var(--radius-control)`
    - `--card-bg`, `--card-border`, `--card-radius: var(--radius-card)`, `--card-padding: var(--space-5)`
    - `--board-col-bg: var(--color-stone-100)`, `--board-card-bg: var(--color-card)`
    - `--terminal-bg: var(--color-background)` (`#FAF9F7`), `--terminal-fg: var(--color-foreground)` (`#1C1917`), `--terminal-header-bg: var(--color-card)`
    - `--diff-add-bg`, `--diff-add-fg`, `--diff-del-bg`, `--diff-del-fg`

### 7.2 Screens & Navigation Structure
1. **App Shell (Persistent Left Sidebar + Main Canvas)**:
   - Sidebar (`#F2F0EC`): `"All Repositories"` shortcut, registered Repository list (with missing-path warning dot & active PTY dot), `"+ Add Repository"` button, and bottom `"Settings"` link.
2. **All Repositories Board View** *(SQLite-only, `< 100 ms`)*:
   - `PageHeader` + `SearchFilterBar` (search, repo filter, milestone filter, task type filter) + 3-column Kanban Board (`Todo` | `In Progress` | `Done`) with repository badges on every card.
3. **Repository Workspace View** *(triggers Lazy Auto-Scan on open + manual `"Refresh"` button + missing-path error banner if needed)*:
   - **Tab 1 — Milestones**: List/grid of Milestones showing type badge (`Workflow` vs `Quick/Fix`), `slug`, `Done / Total` progress bar, `Completed` badge, and `"+ New Milestone"`.
   - **Tab 2 — All Tasks Board**: 3-column Board across all Milestones of the active repository.
   - **Tab 3 — Folder Explorer**: Left category rail (`Assets`, `Workflows`, `Documentation`, `Code Repo`, `.agents`, `Custom` + `"Configure Mappings"`) + read-only file tree/list from `repo_files_cache`.
4. **Milestone Detail View** *(opened from Tab 1 — Milestones)*:
   - Header with breadcrumb (`Repo / Milestone`), `slug`, progress bar, and sub-tabs:
     - **Sub-Tab A — Board**: 3-column Kanban Board scoped to this Milestone + `"+ Add Task"` modal.
     - **Sub-Tab B — Workflow Stages** *(Workflow Milestones only)*: Ordered configurable stages list showing artifact status (`Not Started` → `"Run <Stage>"`, `Done` → `"Re-run"`), opening the integrated **Theme-Matched Light Embedded Terminal Drawer/Pane** (`xterm.js` on `#FAF9F7` + `"Close & Rescan"` / `"Retry"`).
     - **Sub-Tab C — Git Review**: MR-style diff screen grouped by Git root → Task (with **task index**, changed file list, checkboxes, diff hunks) + `"Unassigned Changes"`, plus sticky Commit Bar (Commit per Task / Commit per Milestone, commit message input, optional unchecked `"Mark selected tasks as Done"` checkbox).
5. **Settings View**:
   - General (CLI binary path, Local API port) + Configurable Workflow Stages manager (reorder, add, edit, toggle enabled).

### 7.3 3-Tier Component Strategy (`REACT_COMPONENT_SOP.md`)
- **Tier 1 (`src/components/ui/`)**: `Button`, `Input`, `Select`, `Textarea`, `Checkbox`, `Badge`, `Card`, `Modal`, `Tabs`, `ProgressBar`, `Spinner`, `Tooltip` — purely visual, token-driven, zero API calls, `<= 250` lines, named exports + JSDoc `@example`.
- **Tier 2 (`src/components/shared/`)**: All 7 Core Archetypes (`PageHeader`, `AsyncStateBoundary`, `DataTable`, `SearchFilterBar`, `FormField`, `FormModal` / `ConfirmDialog`, `StatusBadge`) — zero API calls, built-in 4-state coverage (`loading`, `empty`, `error`, `disabled/busy`), `<= 250` lines, JSDoc `@example`.
- **Tier 3 (`src/features/<module>/components/`)**: Domain-specific components (`RepositorySidebar`, `MilestoneCard`, `KanbanBoard`, `TaskCard`, `TaskFormModal`, `FolderExplorerTree`, `WorkflowStageList`, `EmbeddedTerminalPanel`, `GitDiffTaskGroup`, `GitCommitBar`, `WorkflowStageEditor`) composing Tier 1 & Tier 2 with headless hooks in `features/*/hooks/` powered by TanStack Query + `window.rtm.events.onDataChanged`.
- **Mockup Decision**: `generated in FigCraft at ./mockup/repo-task-manager.figcraft (6 pages, 42 native 3-layer variables, plus PNG previews in ./mockup/previews/)`

---

## 8. Packaging, Windows Porting & Verification Strategy (`TS-12`)

- **Linux Packaging**:
  - Dev mode: `npm run dev` (`electron-vite dev`)
  - Production build: `npm run build:linux` (`electron-vite build && electron-builder --linux AppImage`) + optional `.desktop` generator script.
- **Post-Development Windows Porting Deliverable (`D-030`, `FR-18`)**:
  - `docs/WINDOWS_PORTING_GUIDE.md` authored specifically for AI Agents covering: (1) cross-platform path normalization (`path.sep`, drive letters `C:\`, case-insensitive matching in Git diff matcher & SQLite unique `root_path`), (2) `node-pty` Windows ConPTY backend & `cmd.exe`/`powershell.exe` shell flags, (3) Windows AI CLI binary discovery (`where agy`, `.cmd`/`.exe` resolution), (4) `%APPDATA%\repo-task-manager\data.db` path via `app.getPath('userData')`, and (5) `electron-builder` NSIS/portable target configuration.
- **Verification Commands**:
  - **Unit & Integration Tests**: `npm run test` (`vitest run`)
  - **Design Token Linter (Zero Hardcode Gate)**: `node /home/jepoy/.gemini/config/plugins/ui-ux-pro-max/.claude/skills/design-system/scripts/validate-tokens.cjs --dir src/`
  - **Tier 1/2 Zero-API Boundary Check**: `! grep -rnE "axios\.|fetch\(|useMutation\(" src/components/ui/ src/components/shared/ 2>/dev/null`
  - **File Hygiene (`<= 250` lines & `@example`)**: `wc -l src/components/ui/*.tsx src/components/shared/*.tsx` and `grep -L "@example" src/components/ui/*.tsx src/components/shared/*.tsx`
  - **Lint & Typecheck**: `npm run lint && npx tsc --noEmit`
  - **Build Smoke Check**: `npm run build`

---

## Decision Change Log

| Date | Affected ID | Action | Previous | Updated | Reason |
|---|---|---|---|---|---|
| 2026-12-22 | `TS-01` | `LOCKED` | 3 Electron architecture options | Option A — Unified Electron Main Process + Shared Service Layer (`electron-vite` + `Hono` + `better-sqlite3` WAL) | Selected by Kanselir for YAGNI simplicity, single SQLite lock owner, and `≤ 3 s` startup |
| 2026-12-22 | `TS-09` | `LOCKED` | General Tailwind/shadcn/ui (`D-022`) | Warm Minimalist Workspace (Light-Only, Muted Teal `#0F766E`, Warm Charcoal Terminal `#1A1917`, Balanced-Airy radius `8px`/`10–12px`, `Plus Jakarta Sans` + `IBM Plex Mono`) | Specified by Kanselir (`3`, `1.c`, `2.b`, `3.a`, `4.A`, `5.a`) for 3-Layer Token Architecture and FigCraft mockup |
| 2026-12-22 | `TS-07` | `UPDATED` | Generic duplicated `wf-pipeline` stages | Embed interactive Design Token System picker (options + references → knob refinement) in `rtm-architect` and native **FigCraft** (`.figcraft`) mockup generation in `rtm-mockup` | Requested by Kanselir so every future project using `skills/rtm-workflow/` follows the same interactive design-token + FigCraft workflow |
| 2026-12-22 | `TS-09`, `TS-10` | `REFINED` | Initial FigCraft mockup with rounded metadata pills & `RepoTask` name | Locked brand name **`TaskSelf`**, zero-badge-clutter plain-text metadata, `>` breadcrumbs, strict `IBM Plex Mono` only for code/paths/CLI/diffs, `#CCFBF1` active workflow stage highlight, `#1C1917` Git Review borders, and outline-only edge-state banners | All 44 FigCraft review comments resolved and visually verified by Kanselir |
| 2026-12-22 | `TS-09` | `UPDATED` | Embedded Terminal Warm Charcoal (`#1A1917` bg / `#F2EFE9` fg) | Embedded Terminal uses theme-matched Light background (`#FAF9F7` `--color-background` / `#1C1917` fg + light-mode ANSI palette) | Requested explicitly by Kanselir before `/wf-build` |
