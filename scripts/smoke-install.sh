#!/usr/bin/env bash
# Prueba de extremo a extremo de la CLI en un HOME temporal: instalación, idempotencia,
# preservación de configuración existente, sincronización y desinstalación.
# No usa la configuración real del equipo ni credenciales de ninguna plataforma.
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
home="$(mktemp -d)"
trap 'rm -rf "$home"' EXIT
export HOME="$home" AITK_NO_APP_DETECT=1
export PATH="$home/.local/bin:$(dirname "$(command -v node)"):/usr/bin:/bin"
unset CLAUDE_CONFIG_DIR CODEX_HOME XDG_CONFIG_HOME AITK_HOME
cli=(node "$repo/src/cli.ts")

mkdir -p "$home/.claude" "$home/.local/bin"
printf '# Reglas previas\n' > "$home/.claude/CLAUDE.md"

echo "== install"
"${cli[@]}" install --claude --codex --opencode
echo "== install (idempotencia)"
out="$("${cli[@]}" install --claude --codex --opencode)"
echo "$out" | tail -1
echo "$out" | grep -q 'Resumen: [0-9]* unchanged$' || { echo "La segunda instalación no es idempotente"; exit 1; }
[ "$(grep -c 'aitk:begin' "$home/.claude/CLAUDE.md")" = 1 ] || { echo "Bloque duplicado en CLAUDE.md"; exit 1; }

echo "== status / validate / list"
"${cli[@]}" status
"${cli[@]}" validate >/dev/null
"$home/.local/bin/aitk" list skills >/dev/null

echo "== sync"
"${cli[@]}" sync | tail -1

echo "== uninstall"
"${cli[@]}" uninstall --all | tail -1
[ "$(cat "$home/.claude/CLAUDE.md")" = "# Reglas previas" ] || { echo "CLAUDE.md no se restauró"; exit 1; }
left="$(find "$home" -mindepth 1 \( -type f -o -type l \) ! -path "$home/.aitk/*" ! -path "$home/.claude/CLAUDE.md" | sort)"
[ -z "$left" ] || { echo "Quedan restos tras desinstalar:"; echo "$left"; exit 1; }
echo "OK: instalación, idempotencia, sync y desinstalación correctas"
