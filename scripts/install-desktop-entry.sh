#!/usr/bin/env bash
set -euo pipefail

# Optional helper to install a Linux .desktop launcher entry for the built TaskSelf AppImage.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APPIMAGE_PATH="${1:-$(ls -1 "$REPO_ROOT"/release/TaskSelf-*.AppImage 2>/dev/null | head -n 1 || true)}"

if [ -z "$APPIMAGE_PATH" ] || [ ! -f "$APPIMAGE_PATH" ]; then
  echo "AppImage not found. Run 'npm run build:linux' first, or pass the AppImage path as \$1." >&2
  exit 1
fi

chmod +x "$APPIMAGE_PATH"
DESKTOP_DIR="${HOME}/.local/share/applications"
mkdir -p "$DESKTOP_DIR"

cat > "${DESKTOP_DIR}/taskself.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=TaskSelf
Comment=Local-first repository task manager with Kanban Board, Workflow PTY, and MR Git Review
Exec="${APPIMAGE_PATH}" %U
Terminal=false
Categories=Development;Utility;
StartupWMClass=repo-task-manager
EOF

echo "Installed Linux desktop entry at ${DESKTOP_DIR}/taskself.desktop -> ${APPIMAGE_PATH}"
