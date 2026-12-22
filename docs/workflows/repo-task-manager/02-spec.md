# Functional Specification & Business Flow (FSD): `repo-task-manager`

- **Version**: `1.0`
- **Based On**: [01-discovery-log.md](./01-discovery-log.md)
- **Actors**:
  - **Kanselir** *(Owner / Single Local User)* — full local access without login, authentication, or roles (`D-003`).
  - **AI Agent / Duplicated Workflow Skill** *(Local Automation Actor)* — local CLI process (default `agy`, configurable) running inside Embedded PTY Terminal or external local shell, interacting via Local HTTP REST API `127.0.0.1` (`D-015`, `D-024`, `D-025`, `D-026`).

## Spec Index

### Business Flows (`BF-*`)
| ID | Flow Name | Primary Actor | Status | Refs |
|---|---|---|---|---|
| `BF-01` | Repository Registration, Folder Mapping, Path Recovery & Deletion | Kanselir | `ACTIVE` | `D-006`, `D-008`, `D-011`, `D-014`, `D-016`, `D-019`, `D-020`, `D-022` |
| `BF-02` | Repository Selection → Lazy Auto-Scan, Explorer Indexing & Markdown Checklist Import | Kanselir | `ACTIVE` | `D-004`, `D-005`, `D-006`, `D-015`, `D-016`, `D-018`, `D-019`, `D-020`, `D-023`, `D-025` |
| `BF-03` | Milestone Lifecycle & Configurable Workflow Stage Execution (Embedded PTY Terminal) | Kanselir, AI Agent | `ACTIVE` | `D-017`, `D-018`, `D-024`, `D-025`, `D-026`, `D-027` |
| `BF-04` | Task CRUD, Strict Coding Path Validation & 3-Column Board Management | Kanselir | `ACTIVE` | `D-002`, `D-004`, `D-007`, `D-008`, `D-009`, `D-011`, `D-014`, `D-016`, `D-017`, `D-018` |
| `BF-05` | Local HTTP REST API Consumption & Real-Time UI Sync via Electron IPC | AI Agent, Kanselir | `ACTIVE` | `D-015`, `D-023`, `D-025`, `D-026` |
| `BF-06` | MR-Style Git Diff Review & Selective Commit (Per Task / Per Milestone) | Kanselir | `ACTIVE` | `D-007`, `D-015`, `D-024`, `D-025`, `D-028` |
| `BF-07` | Application Settings, Configurable Workflow Stages & Packaging/Windows Porting Guide | Kanselir | `ACTIVE` | `D-026`, `D-027`, `D-030` |

### Functional Requirements (`FR-*`)
| ID | Requirement | Status | Refs |
|---|---|---|---|
| `FR-01` | Multi-Repository CRUD using native OS folder picker, validating `root_path` existence/uniqueness, supporting path-edit recovery when moved/deleted, and Hard Delete with confirmation (SQLite cascade only, never modifying disk). | `ACTIVE` | `D-008`, `D-011`, `D-014`, `D-016`, `D-020`, `D-022`, `BF-01` |
| `FR-02` | Repository Workspace navigation with 3 top-level tabs (`Milestones`, `All Tasks Board`, `Folder Explorer`) plus an instant `"All Repositories"` sidebar view backed solely by SQLite without triggering mass scans. | `ACTIVE` | `D-008`, `D-017`, `D-019`, `D-023`, `BF-02`, `BF-04` |
| `FR-03` | Lazy Auto-Scan triggered automatically when opening/clicking a Repository in the sidebar, plus a manual `"Refresh"` button with per-repository concurrency locking. | `ACTIVE` | `D-019`, `D-020`, `BF-02` |
| `FR-04` | Folder Category auto-detection and manual per-repo path override for 3 categories (`WorkSpace`, `docs`, `Custom`) via native OS folder picker opening at `repository.root_path`, supporting relative paths, repo root (`.`), and external absolute paths in the read-only Folder Explorer and task file-context linking. | `ACTIVE` | `D-005`, `D-032`, `D-025`, `BF-01`, `BF-02` |
| `FR-05` | Read-only 1-way Markdown checklist parser (`- [ ]` / `- [x]`) importing new tasks into SQLite using deduplication key `(repository_id, source_file, normalized_title)`, preserving existing SQLite statuses, reporting skipped unreadable/`>1 MB` files, and flagging disappeared lines as `"Source removed"`. | `ACTIVE` | `D-004`, `D-005`, `D-015`, `D-016`, `D-020`, `BF-02` |
| `FR-06` | 3-level SQLite hierarchy (`Repository → Milestone → Task`) with NanoID primary keys across all core tables (`repositories`, `milestones`, `folder_mappings`, `tasks`, `repo_files_cache`, `workflow_stages`). | `ACTIVE` | `D-017`, `D-027`, `BF-01`, `BF-03`, `BF-04` |
| `FR-07` | Milestone CRUD supporting 2 types (`Workflow` with editable kebab-case `slug` vs `Quick/Fix`), automatic Milestone creation/mapping from scanned `.md` paths, `"General"` fallback Milestone for manual tasks, and automatic `Done / Total` progress & `Completed` status computation. | `ACTIVE` | `D-018`, `D-024`, `BF-02`, `BF-03` |
| `FR-08` | Two-tier Configurable Workflow Stages: Global default preset (`workflow_stages` table, seeded with 8 duplicated stages from `wf-pipeline` without modifying the original plugin) plus optional Per-Milestone override (`milestone_workflow_stages` table cloned from Global) allowing add, edit, reorder, enable/disable, delete, and `"Reset to Global"`. | `ACTIVE` | `D-024`, `D-031`, `BF-03`, `BF-07` |
| `FR-09` | Embedded PTY Terminal (`node-pty` + `xterm.js`) inside the Electron window launched from Workflow Milestone stage buttons (`Run <Stage>` / `Re-run` with soft-warning if prior stage is unfinished), defaulting to `agy` (configurable in Settings), max 1 active session per repository, with injected `RTM_*` environment variables. | `ACTIVE` | `D-024`, `D-025`, `D-026`, `BF-03` |
| `FR-10` | Workflow session auto-close and Lazy-Rescan triggered by Local HTTP callback `POST /api/workflow-sessions/:id/complete` from duplicated workflow skill, with manual `"Close & Rescan"` fallback and error-retaining `"Retry"` / `"Close & Rescan"` controls on non-zero CLI exit. | `ACTIVE` | `D-026`, `BF-03`, `BF-05` |
| `FR-11` | Task CRUD (create, edit, Hard Delete with confirmation) with minimal required fields (`repository`, `milestone_id`, `title` 1–200 chars, `task_type`, `target_path` for Coding or `category` for Non-Coding) and optional fields (`description`, `priority`, `due_date`, linked explorer files). | `ACTIVE` | `D-004`, `D-007`, `D-014`, `D-016`, `D-018`, `BF-04` |
| `FR-12` | Strict Coding `target_path` validation requiring an existing file or folder on disk (relative inside repo or absolute external path) upon create/edit, and non-destructive `"Target path missing"` badge detection during scans. | `ACTIVE` | `D-007`, `D-016`, `D-020`, `BF-02`, `BF-04` |
| `FR-13` | 3-Column Kanban Board (`Todo`, `In Progress`, `Done`) supporting free drag/click status transitions, per-Milestone, per-Repository, and `"All Repositories"` views with `repository_id` badges, search, and filters (Milestone, Task Type, Status). | `ACTIVE` | `D-002`, `D-008`, `D-009`, `D-011`, `D-016`, `BF-04` |
| `FR-14` | Local HTTP REST API bound strictly to `127.0.0.1` (default port `43123`, configurable in Settings) serving UI & local AI Agents/Skills (read repos/milestones/tasks + `target_path`, create/PATCH task status, trigger session completion callback) and broadcasting real-time Electron IPC events to refresh UI automatically. | `ACTIVE` | `D-015`, `D-023`, `D-025`, `D-026`, `BF-05` |
| `FR-15` | MR-Style Git Diff Review per Milestone via local `/usr/bin/git` (`status --porcelain`, `diff`, untracked file content), auto-matching changed files to Tasks by most-specific `target_path` + `"Unassigned Changes"`, displaying affected **task index** and changed files per task, and grouping external Git roots separately when external Coding paths exist. | `ACTIVE` | `D-007`, `D-024`, `D-025`, `D-028`, `BF-06` |
| `FR-16` | Isolated Selective Git Commit (per Task or per Milestone) using file/task checkboxes and explicit user commit message, committing strictly the checked files without including unrelated pre-staged files, plus an optional *(default unchecked)* checkbox to mark committed tasks as `Done`. | `ACTIVE` | `D-015`, `D-024`, `D-025`, `D-028`, `BF-06` |
| `FR-17` | Application Settings screen to configure default AI CLI binary path (`agy`/`gemini`/`claude`), Local HTTP REST API port, and workflow stages, persisted locally in SQLite/Electron user config. | `ACTIVE` | `D-026`, `D-027`, `D-030`, `BF-07` |
| `FR-18` | Linux Electron local dev (`npm run dev`) and local Linux AppImage build (optional `.desktop` shortcut) storing persistent SQLite at `~/.config/repo-task-manager/data.db`, accompanied by post-development deliverable `docs/WINDOWS_PORTING_GUIDE.md` for AI Agents. | `ACTIVE` | `D-022`, `D-030`, `BF-07` |

### Business Rules & Edge Cases (`BR-*`)
| ID | Rule / Constraint | Status | Refs |
|---|---|---|---|
| `BR-01` | Single-user local-only policy: zero authentication, login, user roles, cloud sync, or external SaaS integration. | `ACTIVE` | `D-003`, `D-023`, `D-024`, `BF-01` |
| `BR-02` | `repositories.root_path` MUST point to an existing readable directory on disk and MUST be unique (normalized absolute path) in SQLite. | `ACTIVE` | `D-016`, `BF-01` |
| `BR-03` | Add Repository persists metadata only and MUST NOT scan disk upfront; Lazy Auto-Scan executes only when the user selects/opens that repository or clicks manual Refresh. | `ACTIVE` | `D-019`, `BF-01`, `BF-02` |
| `BR-04` | Repository scanning and `.md` parsing are 100% read-only: the app MUST NEVER write, modify, or delete `.md` files or auto-create folders inside user repositories. | `ACTIVE` | `D-025`, `BF-02` |
| `BR-05` | Hard scan limits: skip `.git`, `node_modules`, `dist`, `build`, `target`, `.next`, `__pycache__`, `.venv`, `vendor`; max directory depth `6`; max `.md` file size `1 MB`; max `5,000` cached file entries per repository. | `ACTIVE` | `D-016`, `BF-02` |
| `BR-06` | SQLite-wins rescan rule: deduplicate `.md` checklists by `(repository_id, source_file, normalized_title)`; insert only unseen items; NEVER overwrite an existing task's SQLite status; mark disappeared checklist items with `"Source removed"` without deleting them. | `ACTIVE` | `D-015`, `D-020`, `BF-02` |
| `BR-07` | Task & Milestone invariants: `tasks.title` length MUST be `1–200` chars; every Task MUST have a non-null `milestone_id` (default `"General"`); Milestone progress = `Done / Total`, status = `Completed` iff `Total > 0` and `Done == Total`. | `ACTIVE` | `D-016`, `D-018`, `BF-03`, `BF-04` |
| `BR-08` | Strict Coding `target_path` rule: on Coding Task create/edit, `target_path` (relative to repo root or absolute external path) MUST exist on disk; if missing during a later scan, preserve the Task and display `"Target path missing"` badge. | `ACTIVE` | `D-007`, `D-016`, `D-020`, `BF-02`, `BF-04` |
| `BR-09` | Free Board transitions (`Todo` ↔ `In Progress` ↔ `Done`); marking a task `Done` happens only via explicit user action, optional post-commit opt-in checkbox, or explicit AI Agent API `PATCH` when work is complete with no revisions. | `ACTIVE` | `D-009`, `D-015`, `D-016`, `BF-04`, `BF-05`, `BF-06` |
| `BR-10` | Hard Delete with confirmation dialog only: deleting a Repository cascades to its Milestones, Tasks, Folder Mappings, and File Cache inside SQLite without touching disk files; `Done` tasks are retained permanently with no auto-purge. | `ACTIVE` | `D-014`, `BF-01`, `BF-04` |
| `BR-11` | Fail-safe scan resilience: missing `root_path` shows an error banner + `"Edit Path"` recovery while preserving SQLite data; corrupt/permission-denied/`>1 MB` `.md` files are partially skipped with warning summary; concurrent scans for the same `repository_id` are guarded by an in-memory lock. | `ACTIVE` | `D-020`, `BF-02` |
| `BR-12` | Immutability of existing `wf-pipeline`: the installed `wf-pipeline` plugin/skills MUST NOT be edited; custom workflow skills invoked by this app MUST be created as separate duplicated skill definitions. | `ACTIVE` | `D-024`, `D-027`, `BF-03` |
| `BR-13` | Embedded PTY session guard: max `1` active terminal session per `repository_id` at a time; skipping an earlier stage shows a non-blocking soft warning; non-zero CLI exit keeps the terminal open with error logs + `"Retry"` / `"Close & Rescan"` buttons. | `ACTIVE` | `D-026`, `BF-03` |
| `BR-14` | Git Review matching & commit isolation: detect modified, deleted, and untracked files; tie-break multi-task path overlaps by most-specific (exact/longest) `target_path`; place unmatched files in `"Unassigned Changes"`; display affected task indices; handle non-Git folders gracefully; commit ONLY checked files without sweeping unrelated pre-staged files. | `ACTIVE` | `D-025`, `D-028`, `BF-06` |
| `BR-15` | Localhost security & Electron hardening: REST API binds strictly to `127.0.0.1`; Electron Renderer runs with `contextIsolation: true` and `nodeIntegration: false`; Git commit requires explicit user action and a non-empty commit message. | `ACTIVE` | `D-023`, `D-025`, `BF-05`, `BF-06` |
| `BR-16` | Performance & persistence NFRs: cold startup `≤ 3 s`, Lazy Auto-Scan (≤ 5,000 files, depth 6) `≤ 2 s`, Board status transition and `"All Repositories"` query `< 100 ms`; SQLite DB stored persistently at `~/.config/repo-task-manager/data.db`. | `ACTIVE` | `D-023`, `D-030`, `BF-02`, `BF-04`, `BF-07` |

### Acceptance Criteria (`AC-*`)
| ID | Verifiable Criterion (Given / When / Then) | Status | Refs |
|---|---|---|---|
| `AC-01` | **Given** Kanselir clicks `"Add Repository"` and selects a valid existing directory via the native folder picker, **when** the path is not yet registered, **then** the repository is saved in SQLite with a NanoID without running a disk scan, appears in the sidebar, and rejects duplicate or non-existent paths with an inline validation error. | `ACTIVE` | `FR-01`, `FR-06`, `BR-02`, `BR-03` |
| `AC-02` | **Given** a registered repository has Milestones, Tasks, Folder Mappings, and cached files in SQLite, **when** Kanselir clicks `"Delete Repository"` and confirms the dialog, **then** all related SQLite rows are cascade-deleted while zero files or folders on disk are altered. | `ACTIVE` | `FR-01`, `BR-10` |
| `AC-03` | **Given** a registered repository's `root_path` was moved or deleted on disk, **when** Kanselir clicks that repository in the sidebar, **then** the app shows an error banner with an `"Edit Path"` action, preserves all existing SQLite milestones/tasks intact, and resumes scanning once a valid path is updated. | `ACTIVE` | `FR-01`, `FR-03`, `BR-11` |
| `AC-04` | **Given** a repository contains folders matching default aliases for `WorkSpace` (`src`, `app`, `code`, `packages`, `apps`) and `docs` (`docs`, `documentation`, `doc`, `notes`, `docs/workflows`), **when** Lazy Auto-Scan runs or Kanselir overrides any of `WorkSpace`, `docs`, or `Custom` via the native OS folder picker starting at `root_path` (supporting relative subfolder, `.`, or absolute path), **then** manual overrides take precedence over auto-detection, Folder Explorer lists indexed files within depth 6 (skipping ignore dirs) in `≤ 2 s`, and zero files on disk are modified. | `ACTIVE` | `FR-02`, `FR-03`, `FR-04`, `BR-04`, `BR-05`, `BR-16` |
| `AC-05` | **Given** a repository contains Markdown checklists (`- [ ]` / `- [x]`) including `docs/workflows/<slug>/04-tasks.md`, **when** Lazy Auto-Scan or manual Refresh runs, **then** new items are imported into SQLite under auto-mapped Milestone `<slug>`, duplicate items are not re-inserted, existing SQLite statuses (e.g., `In Progress` or `Done`) are NEVER overwritten, unreadable/`>1 MB` files are skipped with a warning count, and removed `.md` lines are flagged `"Source removed"` instead of deleted. | `ACTIVE` | `FR-05`, `FR-07`, `BR-05`, `BR-06`, `BR-11` |
| `AC-06` | **Given** a scan is currently running on Repository A, **when** Kanselir clicks `"Refresh"` again before it finishes, **then** the per-repository lock prevents concurrent duplicate scans and no duplicate tasks or race conditions occur. | `ACTIVE` | `FR-03`, `BR-11` |
| `AC-07` | **Given** Kanselir is inside a Repository workspace, **when** Kanselir creates a `"Workflow"` Milestone (with editable kebab-case `slug`) or a `"Quick/Fix"` Milestone, **then** both save with NanoID keys, `"Workflow"` displays the Milestone's Workflow Stages sub-tab while `"Quick/Fix"` omits workflow stage buttons, and Milestone progress automatically displays `Done / Total` (becoming `Completed` when `Done == Total > 0`). | `ACTIVE` | `FR-06`, `FR-07`, `BR-07` |
| `AC-08` | **Given** Kanselir opens Settings → Workflow Stages or a Workflow Milestone's Workflow Stages tab, **when** no Milestone override exists, **then** the 8 Global stages are inherited (leaving `wf-pipeline` untouched); **when** Kanselir clicks `"Override for Milestone"`, **then** the Global preset is cloned into `milestone_workflow_stages` for independent add/edit/reorder/toggle/delete without mutating Global, and `"Reset to Global"` reverts the Milestone back to the Global preset. | `ACTIVE` | `FR-08`, `FR-17`, `BR-12` |
| `AC-09` | **Given** a Workflow Milestone has a stage whose expected artifact file does not exist yet (e.g., `01-discovery-log.md`), **when** Kanselir clicks `"Run Discover"`, **then** the Embedded PTY Terminal opens inside the Electron window in the repo `root_path`, runs the configured CLI (`agy` default) with `RTM_API_URL`, `RTM_REPO_ID`, `RTM_MILESTONE_ID`, `RTM_SESSION_ID`, and `RTM_SLUG` injected, and blocks launching a second concurrent terminal in the same repository. | `ACTIVE` | `FR-09`, `BR-13` |
| `AC-10` | **Given** an Embedded PTY Terminal workflow session is running, **when** the duplicated workflow skill calls `POST http://127.0.0.1:<port>/api/workflow-sessions/:id/complete` (or Kanselir clicks `"Close & Rescan"`), **then** the terminal closes cleanly, the UI returns to the Milestone view, and Lazy-Rescan executes automatically; if instead the CLI exits non-zero without callback, the terminal stays open displaying error output with `"Retry"` and `"Close & Rescan"`. | `ACTIVE` | `FR-10`, `FR-14`, `BR-13` |
| `AC-11` | **Given** Kanselir opens the Create Task modal, **when** Kanselir creates a Coding Task with an invalid/non-existent `target_path` or a title outside `1–200` chars, **then** submission is blocked with a validation error; when given a valid existing relative or absolute external `target_path` (or valid folder category for Non-Coding) and optional Milestone (default `"General"`), **then** the Task is saved with NanoID and appears in `Todo`. | `ACTIVE` | `FR-11`, `FR-12`, `BR-07`, `BR-08` |
| `AC-12` | **Given** a Coding Task's `target_path` is later deleted or moved on disk, **when** the repository is scanned, **then** the Task remains in SQLite and displays a `"Target path missing"` badge on its Board card and detail view. | `ACTIVE` | `FR-12`, `BR-08` |
| `AC-13` | **Given** tasks exist across multiple Milestones and Repositories, **when** Kanselir moves a task card freely between `Todo`, `In Progress`, and `Done` or switches to `"All Repositories"` view, **then** status persists to SQLite in `< 100 ms`, Milestone progress recalculates immediately, `"All Repositories"` loads from SQLite without scanning disk and shows each task's repository badge, and search/filters narrow cards accurately. | `ACTIVE` | `FR-02`, `FR-13`, `BR-09`, `BR-16` |
| `AC-14` | **Given** the Electron app is running, **when** a local AI Agent queries `GET http://127.0.0.1:<port>/api/tasks` and sends `PATCH /api/tasks/:id` with `{ "status": "done" }`, **then** the API listens only on `127.0.0.1`, returns structured JSON including `target_path`, updates SQLite, and pushes an Electron IPC event that updates the React Board and Milestone progress in real time without manual refresh. | `ACTIVE` | `FR-14`, `BR-09`, `BR-15` |
| `AC-15` | **Given** a Milestone's repository has modified, deleted, and untracked Git files (plus optional external Coding Git repo changes), **when** Kanselir opens the Milestone's **Git Review** sub-tab, **then** changes are grouped by Task via most-specific `target_path` (unmatched under `"Unassigned Changes"`), each task displays its **task index** and changed files with readable MR-style diffs, external Git roots appear as separate commit groups, and non-Git repos show an explicit non-Git empty state. | `ACTIVE` | `FR-15`, `BR-14` |
| `AC-16` | **Given** Kanselir checks specific Task(s) or files in Git Review (while an unrelated file was already pre-staged externally via `git add`) and enters a non-empty commit message, **when** Kanselir executes Commit per Task or Commit per Milestone, **then** ONLY the checked files are committed to Git, the unrelated pre-staged file is NOT committed, and task status remains unchanged unless Kanselir explicitly checks `"Mark selected tasks as Done after commit"`. | `ACTIVE` | `FR-16`, `BR-09`, `BR-14`, `BR-15` |
| `AC-17` | **Given** Kanselir opens Settings, **when** Kanselir changes the AI CLI binary path or Local REST API port and saves, **then** subsequent Embedded Terminal sessions use the new CLI binary and the local API port preference persists across app restarts. | `ACTIVE` | `FR-17`, `BR-15` |
| `AC-18` | **Given** development is complete on Linux, **when** Kanselir starts the built AppImage (or `npm run dev`), **then** cold startup completes in `≤ 3 s` with `contextIsolation: true` and `nodeIntegration: false`, SQLite persists across rebuilds at `~/.config/repo-task-manager/data.db`, and `docs/WINDOWS_PORTING_GUIDE.md` exists with complete agent-executable instructions for porting paths, `node-pty`/ConPTY, CLI detection, and packaging to Windows. | `ACTIVE` | `FR-18`, `BR-01`, `BR-15`, `BR-16` |

---

## Detailed Business Flows

### `BF-01`: Repository Registration, Folder Mapping, Path Recovery & Deletion

```mermaid
flowchart TD
    A["Start: Sidebar Repository Controls"] --> B{"Action?"}
    B -->|Add Repository| C["Open Native OS Folder Picker"]
    C --> D{"Directory exists & unique root_path?"}
    D -->|No| E["Show inline validation error"]
    D -->|Yes| F["Save Repository (NanoID) to SQLite — NO upfront scan"]
    F --> G["Append Repository to Sidebar"]

    B -->|Edit Path / Recovery| H["Pick or Enter New root_path"]
    H --> I{"Valid existing & unique directory?"}
    I -->|No| E
    I -->|Yes| J["Update root_path in SQLite & trigger Lazy Auto-Scan"]

    B -->|Configure Folder Mappings| K["Open Folder Mapping Modal (5 Defaults + Custom)"]
    K --> L["Save custom relative path overrides to folder_mappings"]

    B -->|Delete Repository| M["Show Hard Delete Confirmation Dialog"]
    M -->|Cancel| A
    M -->|Confirm| N["Cascade delete Repo, Milestones, Tasks, Mappings & Cache in SQLite (Disk untouched)"]
```

- **Happy Path**:
  1. Kanselir clicks **"Add Repository"** in the left sidebar.
  2. Electron opens the native OS directory picker (`dialog.showOpenDialog`), Kanselir selects a folder and optionally customizes the display name.
  3. Backend validates that `root_path` exists, is a readable directory, and is not already registered (`BR-02`).
  4. Record is saved to `repositories` with a NanoID key **without** triggering a disk scan (`BR-03`).
  5. Repository appears in the sidebar ready to be opened.
- **Exception / Edge Paths**:
  - Duplicate or non-existent `root_path` → rejected with clear inline message.
  - Moved/deleted `root_path` on disk → Kanselir uses `"Edit Path"` from the error banner to re-point the repository without losing SQLite tasks (`BR-11`).
  - Hard Delete → requires confirmation dialog; cascades only SQLite records (`BR-10`).
- **Final Application Outcome**: Repository metadata and optional folder category overrides are persisted cleanly in SQLite; disk files remain untouched.

---

### `BF-02`: Repository Selection → Lazy Auto-Scan, Explorer Indexing & Markdown Checklist Import

```mermaid
flowchart TD
    A["Kanselir clicks Repository in Sidebar (or Refresh)"] --> B{"Scan lock active for repository_id?"}
    B -->|Yes| C["Ignore duplicate trigger & attach to active scan indicator"]
    B -->|No| D["Acquire per-repo scan lock"]
    D --> E{"root_path exists on disk?"}
    E -->|No| F["Show Missing Path Banner + Edit Path Button (Keep SQLite intact)"]
    F --> Z["Release scan lock"]
    E -->|Yes| G["Read-only walk (depth <= 6, max 5,000 files, skip ignore dirs)"]
    G --> H["Auto-detect 5 default folder categories + apply Custom overrides"]
    H --> I["Refresh repo_files_cache in SQLite"]
    I --> J["Parse .md files <= 1 MB for checklists (- [ ] / - [x])"]
    J --> K{"Unreadable / corrupt / > 1 MB .md?"}
    K -->|Yes| L["Skip file & increment partial-skip warning counter"]
    K -->|No| M["Resolve Milestone from folder/file name (e.g. docs/workflows/slug/04-tasks.md -> slug)"]
    L --> N["Check deduplication key (repo_id, source_file, normalized_title)"]
    M --> N
    N --> O{"Task already in SQLite?"}
    O -->|No| P["Insert new Task (NanoID) into SQLite"]
    O -->|Yes| Q["Keep SQLite status unchanged (SQLite wins)"]
    P --> R["Flag vanished .md checklist tasks as 'Source removed'"]
    Q --> R
    R --> S["Verify Coding tasks target_path -> flag missing as 'Target path missing'"]
    S --> T["Recalculate Milestone Done/Total progress & render Workspace (Milestones / All Tasks Board / Explorer)"]
    T --> Z
```

- **Happy Path**:
  1. Kanselir clicks a Repository in the sidebar (or clicks **"Refresh"** while inside it).
  2. App acquires a per-repo lock, verifies `root_path`, walks directories read-only within hard bounds (`depth <= 6`, `<= 5,000` files, skip ignore list) in `≤ 2 s`.
  3. Default folder categories (`Assets`, `Workflows`, `Documentation`, `Code Repo`, `.agents`) + `Custom` overrides are updated and `repo_files_cache` is refreshed.
  4. Valid `.md` files (`<= 1 MB`) are parsed for `- [ ]` / `- [x]` lines; unseen items are inserted under auto-mapped Milestones while existing SQLite tasks keep their current status.
  5. Workspace renders 3 tabs: **Milestones**, **All Tasks Board**, and **Folder Explorer**.
- **Exception / Edge Paths**:
  - `root_path` missing → non-destructive banner + `"Edit Path"` button (`BR-11`).
  - Corrupt/permission-denied/`> 1 MB` `.md` → partial skip with toast/banner count (`BR-11`).
  - Checklist deleted from `.md` → retained in SQLite with `"Source removed"` badge (`BR-06`).
  - Coding `target_path` deleted on disk → retained in SQLite with `"Target path missing"` badge (`BR-08`).
  - Double-click Refresh → serialized/ignored by per-repo lock (`BR-11`).
- **Final Application Outcome**: SQLite `repo_files_cache`, `folder_mappings`, `milestones`, and `tasks` reflect the latest repository state with zero disk mutations and SQLite task statuses preserved.

---

### `BF-03`: Milestone Lifecycle & Configurable Workflow Stage Execution (Embedded PTY Terminal)

```mermaid
sequenceDiagram
    actor K as Kanselir
    participant UI as Electron Renderer (React)
    participant Main as Electron Main Process + SQLite
    participant PTY as Embedded PTY (node-pty)
    participant CLI as AI CLI (agy + Duplicated Skill)

    K->>UI: Create Milestone (Workflow + slug OR Quick/Fix)
    UI->>Main: POST /api/milestones
    Main-->>UI: Milestone saved (NanoID)
    K->>UI: Open Workflow Milestone -> Workflow Stages tab
    UI->>Main: Check artifact files (docs/workflows/<slug>/<artifact>)
    Main-->>UI: Stage statuses (Not Started -> Run / Artifact Found -> Done + Re-run)
    K->>UI: Click "Run <Stage>" (e.g., Discover)
    alt Prior stage unfinished
        UI->>K: Soft-warning confirmation (Continue / Cancel)
    end
    UI->>Main: Request start workflow session (repo_id, milestone_id, stage_id)
    alt Active PTY already running for this repo
        Main-->>UI: Block launch & focus existing terminal
    else Slot available
        Main->>Main: Create workflow_session (NanoID)
        Main->>PTY: Spawn CLI in repo root_path with RTM_* env vars
        PTY->>CLI: Execute configured duplicated skill command
        PTY-->>UI: Stream terminal I/O to xterm.js panel
        alt Duplicated skill finishes cleanly
            CLI->>Main: POST /api/workflow-sessions/:id/complete
            Main->>PTY: Gracefully close PTY session
            Main->>Main: Trigger Lazy-Rescan on repository
            Main-->>UI: IPC event (close terminal + navigate Milestone + refreshed tasks/artifacts)
        else CLI exits non-zero / crashes without callback
            PTY-->>Main: Exit code != 0
            Main-->>UI: Keep terminal open + show Retry & Close/Rescan buttons
        else User clicks manual "Close & Rescan"
            K->>UI: Click "Close & Rescan"
            UI->>Main: Terminate PTY + trigger Lazy-Rescan
            Main-->>UI: Return to Milestone view with updated data
        end
    end
```

- **Happy Path**:
  1. Kanselir creates a Milestone choosing either **Workflow** (generates editable kebab-case `slug`) or **Quick/Fix** (no workflow stages).
  2. Inside a Workflow Milestone, the **Workflow Stages** sub-tab reads enabled rows from `workflow_stages` (ordered) and checks whether each stage's expected artifact exists under `docs/workflows/<slug>/`.
  3. Kanselir clicks **"Run `<Stage>`"** (e.g., `Discover`); Electron spawns an Embedded PTY Terminal (`node-pty` + `xterm.js`) inside the repo `root_path`, injecting `RTM_API_URL`, `RTM_REPO_ID`, `RTM_MILESTONE_ID`, `RTM_SESSION_ID`, and `RTM_SLUG`.
  4. When the duplicated skill finishes, it sends `POST http://127.0.0.1:<port>/api/workflow-sessions/:id/complete`.
  5. Electron closes the terminal panel, navigates back to the Milestone view, and executes Lazy-Rescan so newly generated artifacts/tasks appear immediately.
- **Exception / Edge Paths**:
  - Unfinished prior stage → soft-warning confirmation dialog; user may still proceed (`BR-13`).
  - Existing active terminal in the same repository → launch blocked with prompt to focus or close the active terminal (`BR-13`).
  - CLI crash / non-zero exit → terminal stays visible with error logs + **"Retry"** and **"Close & Rescan"** actions (`BR-13`).
  - Callback never called (manual stop) → Kanselir clicks **"Close & Rescan"** fallback (`FR-10`).
- **Final Application Outcome**: Workflow stage artifacts and newly generated tasks are reflected in the Milestone view automatically, and original `wf-pipeline` skills remain untouched (`BR-12`).

---

### `BF-04`: Task CRUD, Strict Coding Path Validation & 3-Column Board Management

```mermaid
flowchart TD
    A["Kanselir opens Board (Milestone / Repo All Tasks / All Repositories)"] --> B{"Action?"}
    B -->|Create Task| C["Fill required: Repository, Milestone (default General), Title (1-200), Type"]
    C --> D{"Task Type?"}
    D -->|Coding| E["Input relative or absolute external target_path"]
    E --> F{"fs.existsSync(resolvedPath)?"}
    F -->|No| G["Block submit with inline 'Target path must exist on disk' error"]
    F -->|Yes| H["Save Task (NanoID, status=Todo) to SQLite"]
    D -->|Non-Coding| I["Select repo folder Category (5 defaults + Custom) & optional explorer files"]
    I --> H

    B -->|Move Card / Change Status| J["Transition freely: Todo <-> In Progress <-> Done"]
    J --> K["Persist status to SQLite (< 100 ms) & recalculate Milestone Done/Total"]

    B -->|Edit Task| L["Update fields (re-validate strict Coding target_path if changed)"]
    L --> K

    B -->|Delete Task| M["Confirm Hard Delete dialog"]
    M -->|Confirm| N["Delete Task from SQLite & recalculate Milestone Done/Total"]

    B -->|Select All Repositories| O["Query SQLite directly (NO disk scan) & render cards with repository_id badges + filters"]
```

- **Happy Path**:
  1. Kanselir creates a Task from a Milestone Board or Repo Board with minimal required fields (`title`, `task_type`, and `target_path` for Coding or `category` for Non-Coding; `milestone_id` defaults to active Milestone or `"General"`).
  2. For Coding Tasks, backend strictly verifies the target path exists on disk (`BR-08`).
  3. Task appears in the `Todo` column; Kanselir drags or clicks to transition freely between `Todo`, `In Progress`, and `Done` (`< 100 ms`).
  4. Milestone `Done / Total` counter and `Completed` badge recalculate automatically.
  5. Clicking **"All Repositories"** in the sidebar loads all tasks across registered repositories directly from SQLite (`< 100 ms`) with clear repository badges, search, and filters.
- **Exception / Edge Paths**:
  - Empty title or `> 200` chars → blocked (`BR-07`).
  - Non-existent Coding `target_path` → blocked (`BR-08`).
  - Deleting a Task → confirmation dialog required; Hard Delete from SQLite only (`BR-10`).
- **Final Application Outcome**: Every task is unambiguously linked to a Repository and Milestone with verified paths and instant Board visibility.

---

### `BF-05`: Local HTTP REST API Consumption & Real-Time UI Sync via Electron IPC

```mermaid
sequenceDiagram
    participant Agent as Local AI Agent / Duplicated Skill
    participant API as Local HTTP REST API (127.0.0.1:43123)
    participant DB as SQLite (better-sqlite3)
    participant IPC as Electron IPC Bridge
    participant UI as React Renderer

    Agent->>API: GET /api/tasks?repository_id=...&milestone_id=...
    API->>DB: Query tasks with validated target_path & metadata
    DB-->>API: Task list
    API-->>Agent: 200 OK JSON

    Note over Agent: Agent completes coding/review work with zero revisions
    Agent->>API: PATCH /api/tasks/:id { "status": "done" }
    API->>DB: Update task status & recompute milestone progress
    DB-->>API: Updated Task + Milestone summary
    API->>IPC: Emit "rtm:data-changed" (type: task-updated, payload)
    IPC-->>UI: Push live update to React store
    UI-->>UI: Move card to Done & update Milestone progress bar in real time
    API-->>Agent: 200 OK JSON
```

- **Happy Path**:
  1. On Electron startup, Main Process binds Local HTTP REST API strictly to `127.0.0.1:<configured_port>` (default `43123`).
  2. Local AI Agent / duplicated skill fetches assigned tasks and exact `target_path` values via REST API.
  3. When work finishes with no pending revisions, Agent sends `PATCH /api/tasks/:id` (`status: "done"`) or `POST /api/workflow-sessions/:id/complete`.
  4. Main Process commits to SQLite and pushes an IPC event so the React UI updates in real time without manual refresh.
- **Exception / Edge Paths**:
  - Configured port already in use → clear startup notification directing Kanselir to change port in Settings (`FR-17`).
  - Invalid `task_id` or malformed payload → returns `404` / `400` JSON with descriptive error; SQLite untouched.
  - Non-loopback external requests → unreachable by design since server binds `127.0.0.1` only (`BR-15`).
- **Final Application Outcome**: AI Agents and Electron UI share a single consistent SQLite truth with live visual synchronization.

---

### `BF-06`: MR-Style Git Diff Review & Selective Commit (Per Task / Per Milestone)

```mermaid
flowchart TD
    A["Kanselir opens Git Review sub-tab on a Milestone"] --> B["Detect Git root(s): repo root_path + any external Coding task Git roots"]
    B --> C{"Is valid Git repository?"}
    C -->|No| D["Show empty state: 'Bukan Git repository — Git Review nonaktif'"]
    C -->|Yes| E["Run /usr/bin/git status --porcelain & git diff (+ read untracked files)"]
    E --> F{"Any changed/untracked files?"}
    F -->|No| G["Show clean working tree state"]
    F -->|Yes| H["Auto-match each file to Milestone Tasks via most-specific (exact/longest) target_path"]
    H --> I["Unmatched files -> 'Unassigned Changes' group"]
    I --> J["Render MR-style Diff UI: Task Index, changed file list per Task, diff viewer & checkboxes"]
    J --> K["Kanselir reviews diffs, checks Task(s)/files (Per Task or Per Milestone), enters commit message"]
    K --> L{"Selected files > 0 AND commit message non-empty?"}
    L -->|No| M["Disable/reject Commit with validation hint"]
    L -->|Yes| N["Execute isolated commit for ONLY checked files (preserve unrelated pre-staged files)"]
    N --> O{"Git commit succeeded?"}
    O -->|No| P["Show Git stderr error without changing task statuses"]
    O -->|Yes| Q{"Optional checkbox 'Mark selected tasks Done' checked?"}
    Q -->|Yes| R["Update selected tasks -> Done in SQLite & refresh Milestone progress"]
    Q -->|No| S["Keep task statuses unchanged (D-015)"]
    R --> T["Refresh Git Review diff list & show commit hash toast"]
    S --> T
```

- **Happy Path**:
  1. Kanselir opens the **Git Review** sub-tab inside a Milestone.
  2. App inspects the repository's Git root (plus any distinct Git root belonging to an external Coding `target_path`) via `/usr/bin/git status --porcelain` and `git diff` (including untracked files).
  3. Changed files are auto-matched to Tasks by most-specific `target_path`, unmatched files go to `"Unassigned Changes"`, and each Task section displays its **task index**, file count, changed filenames, and MR-style diff hunks.
  4. Kanselir checks either a single Task's files (**Commit per Task**) or multiple/all Milestone files (**Commit per Milestone**), types a commit message, and clicks **Commit**.
  5. App commits strictly the selected files (isolating any unrelated pre-staged files), optionally marks selected tasks `Done` only if the opt-in checkbox was checked, and refreshes the diff list with the resulting commit hash.
- **Exception / Edge Paths**:
  - Folder is not a Git repository → clean non-error empty state (`BR-14`).
  - Multiple tasks overlap a path (e.g., folder `src/auth/` vs file `src/auth/login.ts`) → most-specific path wins; affected task indices remain visible (`BR-14`).
  - Git hook / commit failure (e.g., pre-commit hook error or missing `user.name`/`user.email`) → surface raw `stderr`, keep task statuses unchanged (`BR-09`).
- **Final Application Outcome**: Clean, granular Git commits per Task or per Milestone directly verified via MR-style review without accidental commits.

---

### `BF-07`: Application Settings, Configurable Workflow Stages & Packaging/Windows Porting Guide

```mermaid
flowchart TD
    A["Kanselir opens Settings"] --> B{"Section?"}
    B -->|General / CLI & API| C["Edit default AI CLI binary (agy/gemini/claude) & Local API port (default 43123)"]
    C --> D["Validate binary path / port range & persist to SQLite/config"]
    B -->|Workflow Stages| E["View 8 duplicated preset stages in workflow_stages"]
    E --> F["Add / Edit / Reorder / Enable-Disable stage name, skill command, artifact filename"]
    F --> G["Persist to SQLite (Original wf-pipeline untouched)"]
    B -->|Packaging & Windows Handoff| H["Build local Linux AppImage (+ optional .desktop) using ~/.config/repo-task-manager/data.db"]
    H --> I["Deliver docs/WINDOWS_PORTING_GUIDE.md for AI Agents"]
```

- **Happy Path**:
  1. Kanselir adjusts CLI binary path, Local API port, or customizes `workflow_stages` (order, command, expected artifact, enabled toggle) in Settings.
  2. Changes persist locally and immediately apply to subsequent Workflow Milestone runs.
  3. Application runs via `npm run dev` or local Linux AppImage while preserving SQLite at `~/.config/repo-task-manager/data.db`, and ships `docs/WINDOWS_PORTING_GUIDE.md` upon completion.
- **Exception / Edge Paths**:
  - Invalid CLI binary path → inline warning so Kanselir knows before spawning PTY.
  - Invalid/out-of-range port (`< 1024` or `> 65535`) → blocked with validation error.
- **Final Application Outcome**: Flexible local workflow configuration, resilient Linux desktop packaging, and clear Windows porting roadmap for AI Agents.

---

## Decision Change Log

| Date | Affected ID | Action | Previous | Updated | Reason |
|---|---|---|---|---|---|
| 2026-12-21 | `BF-02`, `BF-04` | `CLARIFIED` | General sidebar + Board navigation (`D-008`, `D-017`, `D-019`) | Locked 3-tab Repo Workspace (`Milestones`, `All Tasks Board`, `Folder Explorer`) + SQLite-only `"All Repositories"` view | Confirmed by Kanselir during `/wf-business-flow` to keep 3-level hierarchy clean and `< 100 ms` fast |
| 2026-12-21 | `BF-03` | `CLARIFIED` | Configurable workflow stages + Embedded Terminal (`D-026`, `D-027`) | Locked editable kebab-case `slug`, non-strict stage soft-warnings, max 1 PTY per repo, `RTM_*` env var injection, and keep-open error state on non-zero exit | Confirmed by Kanselir during `/wf-business-flow` to prevent repo file conflicts and preserve CLI error logs |
| 2026-12-21 | `BF-06` | `CLARIFIED` | Auto-match Git diff + selective commit (`D-025`, `D-028`) | Locked untracked detection, external Git root grouping, most-specific path tie-breaker, isolated staging commit, and optional unchecked `"Mark Done after commit"` checkbox | Confirmed by Kanselir during `/wf-business-flow` to prevent accidental commits and honor `D-015` |
| 2026-12-21 | `BF-05` | `CLARIFIED` | Local HTTP REST API (`127.0.0.1`, `D-023`, `D-026`) | Locked default port `43123` (configurable) + Electron IPC real-time UI sync on every REST mutation | Confirmed by Kanselir during `/wf-business-flow` for live Board & terminal sync |
