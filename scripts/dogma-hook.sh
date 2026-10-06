#!/usr/bin/env bash
# Hook PostToolUse (Edit|Write|MultiEdit) de Claude Code. Corre en cada edición de
# cualquier proyecto, así que filtra barato antes de arrancar node.
input="$(cat)"
case "$input" in
  *CV-base-ES.yaml*) ;;
  *) exit 0 ;;
esac

# Los hooks no cargan nvm: si node no está en PATH, usar el nvm más nuevo.
if ! command -v node >/dev/null 2>&1; then
  nvm_bin="$(ls -d "$HOME"/.nvm/versions/node/*/bin 2>/dev/null | sort -V | tail -1)"
  [ -n "$nvm_bin" ] && PATH="$nvm_bin:$PATH"
fi
command -v node >/dev/null 2>&1 || exit 0

printf '%s' "$input" | node "$(dirname "$0")/dogma-hook.mjs"
