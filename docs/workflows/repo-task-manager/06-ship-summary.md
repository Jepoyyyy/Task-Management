# Ship Summary: `repo-task-manager`

- **Workflow**: `repo-task-manager` (**TaskSelf** v1.0.0)
- **Date**: `2026-12-22`
- **Branch / Commit**: `main` (based on `4d361be`; release changes staged/uncommitted awaiting confirmation to commit & push to `origin1/main`)
- **Status**: `READY_FOR_RELEASE`
- **Verification Gate**: [05-verify-report.md](./05-verify-report.md)

## Code Review Summary
- **Reviewer / Tool**: Dual-axis **Gemini Helium (High)** swarm review:
  - `standards-reviewer` (Security, Electron hardening, resource leaks, React SOP, build & git hygiene)
  - `spec-docs-reviewer` (Spec/architecture traceability, `skills/rtm-workflow/`, `docs/WINDOWS_PORTING_GUIDE.md`, release docs)
- **Findings Resolved**:
  - **CRITICAL**: `0`
  - **HIGH**: `4/4` resolved
    1. `GitService.buildUntrackedDiff`: switched `fs.stat` to `fs.lstat` + `fs.readlink` so untracked symlinks never leak external file contents.
    2. `GitService.commitSelectedFiles` & `TaskService.markManyDone`: validated `git_root` belongs to discovered milestone roots and scoped `mark_task_ids_done` updates by `milestone_id`.
    3. `electron/main/index.ts` & `api/server.ts`: replaced fire-and-forget shutdown with guarded async `before-quit` (`closeAllConnections()` + `await apiServer.close()` before `dbCtx.close()`).
    4. `electron/main/index.ts`: added `setWindowOpenHandler(() => ({ action: 'deny' }))` and same-origin `will-navigate` lockdown.
  - **MEDIUM**: `11/11` resolved across standards & spec axes
    - `MilestoneService.getStageStatuses`: prevented `Build` stage from showing `artifact_found` prematurely when `04-tasks.md` is freshly created by `Project Task` (`FR-08`, `AC-08`).
    - `AllRepositoriesBoardPage` & `RepositoryWorkspacePage`: added Milestone filter dropdown (plus Type/Priority on Repo Board) (`FR-13`, `AC-13`).
    - `api/server.ts`: added `parseJsonBody` (`400` on invalid JSON), enforced `CompleteWorkflowSessionSchema` validation, and passed `parsed.data.status` into `completeFromCallback`.
    - `PtyService`: fixed async `closed_by_callback` race with `callbackClosedIds` `Set`, added upfront `isExistingDirectory` check + spawn-failure cleanup (`REPO_PATH_MISSING`), and added optional `useConpty?: boolean` to `PtySpawner`.
    - `register-ipc.ts`: removed non-null `BrowserWindow.getFocusedWindow()!` assertions and added full `ipcMain.removeHandler` / `removeAllListeners` teardown.
    - `GitCommitBar` & `GitReviewPanel`: returned `Promise<boolean>` so commit message is preserved when commit fails.
    - `WorkflowStagesPanel`, `EmbeddedTerminalPanel`, `electron/main/index.ts`: added missing `.catch` handlers on PTY Retry/Close and bootstrap.
    - `.gitignore`: added `*.tsbuildinfo` and removed untracked `tsconfig.*.tsbuildinfo`.
    - `postcss.config.js` -> `postcss.config.cjs`: silenced Node ESM reparsing warning.
    - `electron-builder.yml`: added `**/node-pty/prebuilds/**/*` to `asarUnpack`.
    - `docs/WINDOWS_PORTING_GUIDE.md` & `skills/rtm-workflow/rtm-build/SKILL.md`: synced `replaceMappings`, `useConpty`, `tokens:validate` caveat, and guarded `curl` snippets.
  - **LOW (non-blocking follow-ups noted)**:
    - API response casing/extra fields differ slightly from `03-architecture.md` §4.1 (documented accurately in `README.md`).
    - `window.rtm.pty.getActiveSessions()` bridge helper is currently unused (`WorkflowStagesPanel` shows inline `409` error text without a Focus button).
    - `GitReviewPanel` re-selects remaining task files after partial commit when `total_changed_files` changes.
    - `TaskFormModal.tsx` / `RepositoryWorkspacePage.tsx` exceed ~250L hygiene target (Tier 1/2 shared components are all `<= 100L`).
    - Hardcoded Linux defaults (`/home/jepoy/.local/bin/agy`, `/usr/bin/git`, `tokens:validate` host path) and missing `build/` icon assets (covered in `docs/WINDOWS_PORTING_GUIDE.md`).

## Changes Delivered
- **Spec Coverage**:
  - `BF-01..BF-07`: **7/7** implemented
  - `FR-01..FR-18`: **18/18** implemented (`FR-08` and `FR-13` completed in ship review fixes)
  - `BR-01..BR-16`: **16/16** enforced
  - `AC-01..AC-18`: **17/18** automated/code-verified (`AC-18` Linux AppImage artifact build & cold-start check awaits local `npm run build:linux`)
- **Key Files Modified in Ship Hardening**:
  - Backend: `electron/main/index.ts`, `electron/main/api/server.ts`, `electron/main/ipc/register-ipc.ts`, `electron/main/services/git-service.ts`, `electron/main/services/task-service.ts`, `electron/main/services/pty-service.ts`, `electron/main/services/milestone-service.ts`
  - Frontend: `src/features/git-review/components/GitCommitBar.tsx`, `src/features/git-review/components/GitReviewPanel.tsx`, `src/features/milestones/components/WorkflowStagesPanel.tsx`, `src/features/terminal/components/EmbeddedTerminalPanel.tsx`, `src/pages/AllRepositoriesBoardPage.tsx`, `src/pages/RepositoryWorkspacePage.tsx`
  - Tests: `tests/integration/git-service.test.ts`, `tests/unit/pty-service.test.ts`
  - Hygiene & Skills: `.gitignore`, `postcss.config.cjs` (removed `postcss.config.js`), `electron-builder.yml`, `skills/rtm-workflow/rtm-build/SKILL.md`
- **Docs / Changelog Updated**:
  - `yes`: [README.md](../../../README.md), [CHANGELOG.md](../../../CHANGELOG.md), [docs/WINDOWS_PORTING_GUIDE.md](../../WINDOWS_PORTING_GUIDE.md), [06-ship-summary.md](./06-ship-summary.md)

## PR Title & Description Draft
- **Title**: `feat: release TaskSelf v1.0.0 local-first repository task manager`
- **Summary**:
  - Ships complete MVP v1 of **TaskSelf** (`repo-task-manager`): Electron + React + TypeScript + SQLite (WAL) desktop app with Lazy Auto-Scan, 5+1 folder categories, Milestone Workflow pipeline + embedded light `xterm.js`/`node-pty` terminal, duplicated 8-stage `rtm-*` skills, loopback `Hono` REST API (`127.0.0.1:43123` with ephemeral fallback), MR-style Git diff review, and isolated selective commits.
  - Applies all 4 HIGH and 11 MEDIUM hardening fixes identified by dual-axis Gemini Helium (High) review (symlink diff safety, milestone-scoped git commit & task updates, guarded async shutdown, navigation/popup lockdown, PTY callback race & failure handling, `Build` stage status accuracy, Board Milestone/Type/Priority filters, and build/git hygiene).
  - Adds `README.md`, `CHANGELOG.md`, `docs/WINDOWS_PORTING_GUIDE.md`, and `06-ship-summary.md`.
- **Test Plan** (all verified post-fix on 2026-12-22):
  - `npm run test` → **PASS** (`11/11` test files, `27/27` tests, `1.45s`)
  - `npm run typecheck` → **PASS** (`0` errors across `tsconfig.node.json` & `tsconfig.web.json`)
  - `npm run lint` → **PASS** (`0` errors, `0` warnings)
  - `npm run tokens:validate` → **PASS** (`No token violations found`)
  - `npm run build` → **PASS** (`out/main/index.js` `105.04 kB`, `out/preload/index.js` `1.85 kB`, `out/renderer/assets/index-BJuBHdmh.js` `1,033.37 kB` + lazy `xterm-DCMCnV3n.js` `414.69 kB` & `addon-fit-DiHYB7bJ.js` `2.88 kB`)
  - Tier 1/2 SOP API check (`! grep -rnE "axios\.|fetch\(|useMutation\(" src/components/ui/ src/components/shared/`) → **PASS** (`SOP_API_CHECK=PASS`)

## Handoff / Post-Release Notes
- **Install Duplicated Workflow Skills**: Run `./scripts/install-rtm-skills.sh` to copy `skills/rtm-workflow/rtm-*` into `~/.agents/skills/` (original `/home/jepoy/.gemini/config/plugins/wf-pipeline/` remains untouched).
- **Package Linux AppImage**: Run `npm run rebuild:electron && npm run build:linux` to produce `release/TaskSelf-1.0.0-x86_64.AppImage` and confirm cold startup `<= 3 s`; optionally run `./scripts/install-desktop-entry.sh`. (Run `npm run rebuild:node` afterwards before re-running `npm run test`.)
- **Settings Caveat**: Changing `api_port` in Settings requires restarting TaskSelf to re-bind the HTTP server.
- **Database & Logs**: SQLite persists at `~/.config/repo-task-manager/data.db`; rotating logs live at `~/.config/repo-task-manager/logs/app.log`.
- **Windows Porting**: Follow [docs/WINDOWS_PORTING_GUIDE.md](../../WINDOWS_PORTING_GUIDE.md) when building for Windows 10/11 (`x64`).
- **2-Week Evaluation Criteria (`D-029`)**: Confirm `< 10 s` status visibility across active repos, 1 complete end-to-end Milestone flow, and zero forgotten tasks or wrong paths.
