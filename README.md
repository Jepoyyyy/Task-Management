# TaskSelf

**TaskSelf** (`repo-task-manager` v1.0.0) is a local-first, single-user Electron desktop application for managing multi-repository work with a 3-level hierarchy (`Repository -> Milestone -> Task`), lazy read-only filesystem auto-scanning, an embedded light-mode PTY workflow terminal, and MR-style Git diff review with isolated selective commits.

No login, no cloud sync, no background daemon — everything lives on your machine inside SQLite and local loopback HTTP.

## Core Capabilities

- **Multi-Repository Workspace (`BF-01`)**: Register local repository roots, detect moved/missing directories with inline recovery banners, and hard-delete metadata from SQLite only (never deletes files on disk).
- **Lazy Auto-Scan & Folder Explorer (`BF-02`)**: Read-only scan triggered strictly on repository selection (depth `<= 6`, `<= 5,000` cached entries/repo, `.md <= 1 MB` partial skip, skips `.git`, `node_modules`, `dist`, `build`, `target`, `.next`, `__pycache__`, `.venv`, `vendor`, and symlinks). Uses 3 streamlined categories (`WorkSpace`, `docs`, `Custom`) — all overridable (relative subfolder, repo root `.`, or external absolute path) via native folder picker opening directly at the repository's `root_path`.
- **Milestones & Embedded PTY Workflow Terminal (`BF-03`)**: Group work into `Workflow` or `Quick/Fix` Milestones (plus a default `General` fallback). Workflow stages use a 2-tier model: **Global Default** preset (`workflow_stages`) + optional **Per-Milestone Override** (`milestone_workflow_stages` with `"Override for Milestone"` and `"Reset to Global"`). Run stages directly inside a theme-matched light `xterm.js` + `node-pty` terminal (`agy -i` interactive mode, max 1 active PTY per repo, non-zero exit retention with Retry, Close & Rescan fallback, and automatic completion callback).
- **Kanban Board & Task CRUD (`BF-04`)**: Cross-repository (`All Repositories Board`) and per-repository Kanban boards with Repository, Milestone, Task Type (`Coding`/`Non-Coding`), Priority, and Search filters. Supports drag-and-drop (`@dnd-kit`) and hover next-column arrow buttons. Coding tasks enforce strict disk existence on `target_path`.
- **MR-Style Git Diff Review & Isolated Selective Commit (`BF-06`)**: Discovers the repository Git root and any distinct external Git roots for Coding tasks, groups diffs by task (`Unassigned Changes` for unmatched files), skips symlink target contents on untracked previews, and commits strictly selected files via `git add -N` + `git commit --only` (or temp `GIT_INDEX_FILE` on unborn `HEAD`) without sweeping unrelated pre-staged files. Optional default-unchecked `"Mark selected tasks as Done after commit succeeds"`.
- **Warm Minimalist Light-Only UI**: 3-layer design tokens (`Primitive -> Semantic -> Component`), `Plus Jakarta Sans` UI font + `IBM Plex Mono` for paths/CLI/diffs/terminal, light terminal canvas (`#FAF9F7`/`#1C1917`), and outline-only edge banners.

## Quickstart (Linux)

```bash
npm install
npm run rebuild:electron
npm run dev
```

### Build Linux AppImage

```bash
npm run rebuild:electron
npm run build:linux
# Optional: register desktop launcher entry
./scripts/install-desktop-entry.sh
```

### Install Duplicated `rtm-*` Workflow Skills

Installs the 8 self-contained TaskSelf skills (`skills/rtm-workflow/rtm-*`) into `~/.agents/skills/` without modifying the original `wf-pipeline` plugin:

```bash
./scripts/install-rtm-skills.sh
```

## Development & Quality Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Electron + Vite dev server |
| `npm run build` | Build production main, preload, and renderer bundles (`out/`) |
| `npm run preview` | Preview built Electron bundle |
| `npm run build:linux` | Build Linux AppImage into `release/` |
| `npm run rebuild:electron` | Rebuild native addons (`better-sqlite3`, `node-pty`) for Electron ABI |
| `npm run rebuild:node` | Rebuild native addons for system Node (run before `npm run test` after `build:linux`) |
| `npm run test` | Run Vitest unit & integration test suite |
| `npm run typecheck` | Run TypeScript checks across `tsconfig.node.json` & `tsconfig.web.json` |
| `npm run lint` | Run ESLint across `electron/`, `shared/`, `src/`, `tests/` |
| `npm run tokens:validate` | Validate 3-layer design token compliance in `src/` (Linux host-specific validator path) |

## Architecture & Persistence

- **Stack**: Electron `34`, `electron-vite`, React `19`, TypeScript `5.7`, Tailwind CSS `3.4`, SQLite (`better-sqlite3`, WAL, `foreign_keys = ON`, `busy_timeout = 5000`, NanoID PKs), `Hono` loopback HTTP server, `Zod`, `@tanstack/react-query`, `@dnd-kit`, `node-pty`, `@xterm/xterm`.
- **SQLite Database**: `~/.config/repo-task-manager/data.db` (`%APPDATA%\repo-task-manager\data.db` on Windows).
  - Tables: `repositories`, `folder_mappings`, `milestones`, `tasks`, `repo_files_cache`, `workflow_stages`, `milestone_workflow_stages`, `workflow_sessions`, `app_settings`, `schema_migrations`.
- **Structured Logs**: `~/.config/repo-task-manager/logs/app.log` (rotates at 5 MB to `.1`).
- **Default Settings**: `cli_binary_path = /home/jepoy/.local/bin/agy`, `api_port = 43123` (port changes require app restart).

### Local HTTP REST API (`http://127.0.0.1:43123`)

Strictly bound to loopback `127.0.0.1`. If the configured port is already in use, TaskSelf falls back to an OS-assigned ephemeral `127.0.0.1` port and shows a global warning banner with a shortcut to Settings.

- **Health**: `GET /api/health`
- **Repositories**: `GET|POST /api/repositories`, `PATCH|DELETE /api/repositories/:id`, `POST /api/repositories/:id/scan`, `GET|PUT /api/repositories/:id/mappings`, `GET /api/repositories/:id/files?category=&search=`
- **Milestones**: `GET|POST /api/milestones?repository_id=`, `GET|PATCH|DELETE /api/milestones/:id`, `GET /api/milestones/:id/stages`, `GET /api/milestones/:id/workflow-stages`, `POST|DELETE /api/milestones/:id/workflow-stages/override`, `POST /api/milestones/:id/workflow-stages`, `PUT /api/milestones/:id/workflow-stages/reorder`, `PATCH|DELETE /api/milestones/:id/workflow-stages/:stageId`
- **Tasks**: `GET|POST /api/tasks?repository_id=&milestone_id=&status=&task_type=&priority=&search=`, `PATCH|DELETE /api/tasks/:id`
- **Workflow Stages & Sessions**: `GET|POST /api/workflow-stages`, `PUT /api/workflow-stages/reorder`, `PATCH|DELETE /api/workflow-stages/:id`, `POST /api/workflow-sessions/:id/complete`
- **Git Review & Commit**: `GET /api/milestones/:id/git-review`, `POST /api/milestones/:id/git-commit`
- **Settings**: `GET|PATCH /api/settings`

### PTY Environment Variables

Spawned workflow sessions receive:
`RTM_API_URL`, `RTM_REPO_ID`, `RTM_MILESTONE_ID`, `RTM_SESSION_ID`, `RTM_SLUG`, `TERM=xterm-256color`.

## Known Limitations (v1.0.0)

- API port updates require restarting the app to re-bind the HTTP listener.
- No custom global keyboard shortcuts or automated DB backups in MVP v1 (`D-024`).
- `npm run tokens:validate` points to a Linux host-specific validator path in `package.json`.
- Windows packaging is not yet built; follow the porting checklist below.

## Documentation & Specs

- **Windows Porting Guide**: [docs/WINDOWS_PORTING_GUIDE.md](./docs/WINDOWS_PORTING_GUIDE.md)
- **Workflow Specifications**: [docs/workflows/repo-task-manager/](./docs/workflows/repo-task-manager/)
  - Discovery Log, FSD (`02-spec.md`), TSD (`03-architecture.md`), FigCraft Mockup (`mockup/repo-task-manager.figcraft`), Task Breakdown (`04-tasks.md`), Verify Report (`05-verify-report.md`), Ship Summary (`06-ship-summary.md`).
