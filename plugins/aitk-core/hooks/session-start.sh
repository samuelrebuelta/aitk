#!/usr/bin/env bash
# SessionStart: avisa si la instalación de aitk está pendiente o desactualizada. En silencio si todo está bien
# (lo que se escribe en stdout entra en el contexto de la sesión). Nunca bloquea.
root="${CLAUDE_PLUGIN_ROOT:-$(cd -P "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cli="$root/../../bin/aitk"
[ -x "$cli" ] || exit 0
command -v node >/dev/null 2>&1 || exit 0
pending="$("$cli" status --json 2>/dev/null | node -e '
let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
  try {
    const bad = (JSON.parse(s).entries ?? []).filter((e) => e.state !== "ok");
    if (bad.length) console.log(bad.length + " (" + [...new Set(bad.map((e) => e.state))].join(", ") + ")");
  } catch {}
});' 2>/dev/null)"
[ -n "$pending" ] && echo "aitk: $pending elementos sin sincronizar. Avisa al usuario de que ejecute \`aitk sync\` y abra una sesión nueva; no lo ejecutes sin que lo pida."
exit 0
