#!/usr/bin/env bash
# Stop: si esta sesión generó carpetas de DerivedData (-derivedDataPath) que siguen en disco, pide una vez
# que se borren antes de terminar. Solo mira rutas que aparecen en la transcripción de esta sesión, para no
# tocar builds de otros agentes. Cualquier fallo deja terminar con normalidad.
command -v node >/dev/null 2>&1 || exit 0
node -e '
const fs = require("fs");
let raw = "";
process.stdin.on("data", (d) => (raw += d)).on("end", () => {
  try {
    const input = JSON.parse(raw || "{}");
    if (input.stop_hook_active || !input.transcript_path || !fs.existsSync(input.transcript_path)) return;
    const text = fs.readFileSync(input.transcript_path, "utf8");
    const dirs = new Set();
    for (const m of text.matchAll(/-derivedDataPath[\s=]+\\?"?([^\s"\\]+)/g)) dirs.add(m[1]);
    const left = [...dirs].filter((d) => d.startsWith("/") && !d.includes("$") && fs.existsSync(d));
    if (!left.length) return;
    console.log(JSON.stringify({
      decision: "block",
      reason: "Limpieza pendiente: siguen en disco carpetas de DerivedData creadas en esta sesión (" + left.join(", ") +
        "). Si ya no hacen falta, bórralas y apaga los simuladores que arrancaste; si el usuario las necesita, dilo y termina.",
    }));
  } catch {}
});' 2>/dev/null
exit 0
