#!/usr/bin/env bash
set -euo pipefail

# Installs TaskSelf's duplicated workflow skills into ~/.agents/skills/
# WITHOUT modifying /home/jepoy/.gemini/config/plugins/wf-pipeline/ (BR-12).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SRC_DIR="$REPO_ROOT/skills/rtm-workflow"
TARGET_DIR="${HOME}/.agents/skills"

mkdir -p "$TARGET_DIR"

count=0
for skill_dir in "$SRC_DIR"/rtm-*; do
  [ -d "$skill_dir" ] || continue
  skill_name="$(basename "$skill_dir")"
  rm -rf "${TARGET_DIR:?}/${skill_name}"
  cp -r "$skill_dir" "${TARGET_DIR}/${skill_name}"
  count=$((count + 1))
done

echo "Installed ${count} TaskSelf duplicated workflow skills into ${TARGET_DIR} (wf-pipeline untouched)."
