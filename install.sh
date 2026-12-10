#!/usr/bin/env bash
set -euo pipefail

ACTION="${1:-install}"
TARGET_PATH="${2:-}"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 18+ is required." >&2
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "Error: Node.js 18+ is required." >&2
  exit 1
fi

if [[ "$ACTION" == "install" || "$ACTION" == "uninstall" || "$ACTION" == "restore" ]]; then
  if pgrep -x -i antigravity >/dev/null 2>&1; then
    echo "Error: Close Antigravity completely before running '$ACTION'." >&2
    exit 1
  fi
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -n "$TARGET_PATH" ]; then
  node "$SCRIPT_DIR/manage-clawd.cjs" "$ACTION" "$TARGET_PATH"
else
  node "$SCRIPT_DIR/manage-clawd.cjs" "$ACTION"
fi
