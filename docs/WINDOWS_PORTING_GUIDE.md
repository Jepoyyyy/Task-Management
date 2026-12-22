# Windows Porting Guide for AI Agents (`TaskSelf` / `repo-task-manager`)

> **Audience**: AI Coding Agents porting **TaskSelf** from Linux (`x86_64`) to **Windows 10/11 (`x64`)**.
> **Origin Spec**: `D-030`, `FR-18`, `TS-12` (`docs/workflows/repo-task-manager/03-architecture.md`).
>
> Follow these exact, file-by-file transformations to run, test, and package **TaskSelf** natively on Windows without breaking Linux compatibility.

---

## 1. Prerequisites on Windows Target Machine

Before running `npm install` on Windows:
1. **Node.js 20 LTS or 22/24** (`node -v`, `npm -v`)
2. **Git for Windows** (`git.exe` in `PATH`, usually `C:\Program Files\Git\cmd\git.exe`)
3. **Visual Studio Build Tools** (`Desktop development with C++` + Windows 10/11 SDK) — required by `node-gyp` to compile native addons `better-sqlite3` and `node-pty` (ConPTY).
4. **Python 3** (for `node-gyp` / `wf-pipeline` scripts if used).

---

## 2. File-by-File Porting Checklist (5 Core Changes)

### 2.1 Git Binary Resolution (`electron/main/services/git-service.ts`)
- **Current Linux implementation**:
  ```ts
  const GIT_BIN = '/usr/bin/git';
  ```
- **Windows-compatible change**:
  Replace hardcoded `/usr/bin/git` with platform-aware resolution:
  ```ts
  const GIT_BIN = process.platform === 'win32' ? 'git.exe' : '/usr/bin/git';
  ```
- Also normalize paths returned by `git rev-parse --show-toplevel` (Git for Windows outputs forward slashes like `C:/Users/...`) using `path.normalize(...)` so comparisons against `path.resolve(...)` match on Windows!
- Keep `execFile(GIT_BIN, args, ...)` with `{ windowsHide: true }` to prevent flashing console windows on every `git status`/`git diff`.

### 2.2 Path Normalization & Case-Insensitive Matching (`electron/main/utils/path-utils.ts` & `git-diff-matcher.ts`)
- **Windows drive letters & case insensitivity**:
  - `C:\Users\Jepoy\Project` and `c:\users\jepoy\project` refer to the same folder on NTFS.
  - In `electron/main/utils/path-utils.ts`:
    - Add a `canonicalPathKey(p: string)` helper that normalizes separators and lowercases when `process.platform === 'win32'`.
    - Use `canonicalPathKey` inside `electron/main/utils/git-diff-matcher.ts` (`matchesTargetPath`) so `src\auth\login.ts` and `src/auth/login.ts` match identically on Windows!
  - In `electron/main/services/repo-service.ts`:
    - Check duplicate `root_path` case-insensitively on Windows (`LOWER(root_path) = LOWER(?)` when `process.platform === 'win32'`).
    - In `replaceMappings`, strip both forward and backslashes (`replace(/^[\\/]+|[\\/]+$/g, '')`) instead of only `/`.
  - In `src/features/board/components/TaskFormModal.tsx`:
    - Replace Linux-only prefix stripping `picked.startsWith(`${activeRepo.root_path}/`)` with `path`-separator-safe check supporting both `/` and `\`.

### 2.3 `node-pty` ConPTY Backend & AI CLI Binary Discovery (`electron/main/services/pty-service.ts` & `settings-service.ts` & `seeds.ts`)
- **Default CLI path (`electron/main/db/seeds.ts`)**:
  - Currently defaults to `/home/jepoy/.local/bin/agy`.
  - On Windows, detect default CLI via:
    ```ts
    const defaultCli = process.platform === 'win32' ? 'agy.cmd' : '/home/jepoy/.local/bin/agy';
    ```
- **Executable check (`electron/main/services/settings-service.ts` & `pty-service.ts`)**:
  - Linux checks `accessSync(binPath, constants.X_OK)`. On Windows, `X_OK` is a no-op and binaries like `agy` may be `.cmd`/`.exe` resolved via `PATH`.
  - On `win32`: if `binPath` is a bare command (e.g., `agy` or `gemini`), resolve via `execFileSync('where.exe', [binPath])` or check `existsSync` for `.exe`/`.cmd`/`.bat` extensions.
- **Spawning CLI inside ConPTY (`electron/main/services/pty-service.ts`)**:
  - On Windows, `.cmd` shims (`agy.cmd`, `gemini.cmd`, `claude.cmd`) cannot be spawned directly by `node-pty` without `cmd.exe` or `powershell.exe` wrapping:
    ```ts
    const isWin = process.platform === 'win32';
    const file = isWin ? 'powershell.exe' : cliBinary;
    const args = isWin
      ? ['-NoLogo', '-Command', `& '${cliBinary}' '${resolvedCmd}'`]
      : [resolvedCmd];
    ```
  - Pass `useConpty: true` inside `node-pty` spawn options on Windows 10 1809+ / Windows 11 (`PtySpawner` options type in `electron/main/services/pty-service.ts` already accepts optional `useConpty?: boolean`).

### 2.4 Persistent SQLite Path (`electron/main/index.ts`)
- `TaskSelf` already uses `path.join(app.getPath('userData'), 'data.db')` with `app.setName('repo-task-manager')`.
- **No code change needed**:
  - Linux: `~/.config/repo-task-manager/data.db`
  - Windows: `%APPDATA%\repo-task-manager\data.db` (persists across rebuilds and installer upgrades automatically).

### 2.5 Duplicated Workflow Skills Callback & Installer (`skills/rtm-workflow/` & `scripts/`)
- Windows 10/11 ships `curl.exe` natively (`C:\Windows\System32\curl.exe`), so the callback in `skills/rtm-workflow/*/SKILL.md` works on Windows too — ensure PowerShell scripts use `curl.exe` (not the `Invoke-WebRequest` alias `curl`) or `Invoke-RestMethod`:
  ```powershell
  if ($env:RTM_API_URL -and $env:RTM_SESSION_ID) {
    Invoke-RestMethod -Method Post -Uri "$env:RTM_API_URL/api/workflow-sessions/$env:RTM_SESSION_ID/complete" -ContentType "application/json" -Body '{"status":"completed"}'
  }
  ```
- Create a PowerShell mirror `scripts/install-rtm-skills.ps1` copying `skills\rtm-workflow\rtm-*` into `$HOME\.agents\skills\`.

---

## 3. Windows Packaging (`electron-builder.yml` & `package.json`)

1. Add a `win` block to `electron-builder.yml`:
   ```yaml
   win:
     target:
       - target: nsis
         arch:
           - x64
       - target: portable
         arch:
           - x64
     artifactName: TaskSelf-${version}-${arch}-${target}.${ext}
   nsis:
     oneClick: false
     allowToChangeInstallationDirectory: true
   ```
2. Add script to `package.json`:
   ```json
   "build:win": "electron-vite build && electron-builder --win nsis portable"
   ```
3. Rebuild native addons for Electron before launching `npm run dev` on Windows:
   ```powershell
   npm install
   npm run rebuild:electron
   npm run dev
   ```

---

## 4. Verification Checklist on Windows

After applying the 5 changes above on Windows, run and verify all checks exit `0`:
1. `npm run rebuild:node && npm run test` — verify SQLite, Scanner, Git isolated commit (`git-service.test.ts`), Hono API, and UI tests pass on NTFS.
2. `npm run typecheck && npm run lint && npm run tokens:validate` — zero errors, zero hardcoded token violations *(note: `tokens:validate` in `package.json` currently points to a Linux host-specific validator path; on Windows, skip it or repoint it to a local copy of `validate-tokens.cjs`)*.
3. `npm run rebuild:electron && npm run build:win` — verify `release\TaskSelf-1.0.0-x64-nsis.exe` and `portable` build cleanly.
4. Smoke test in the Windows app:
   - Add a Windows folder (`C:\Users\...\project`) via native Explorer folder picker.
   - Click the repo → confirm Lazy Auto-Scan completes in `≤ 2 s`.
   - Create a Coding task with both a relative path (`src\index.ts`) and an external absolute path (`D:\shared\lib.ts`).
   - Run a Workflow Stage → confirm ConPTY Embedded Terminal renders inside the `#FAF9F7` light terminal canvas and auto-closes + rescans on HTTP callback.
   - Verify MR-Style Git Diff Review + Isolated Selective Commit preserves unrelated pre-staged files.
