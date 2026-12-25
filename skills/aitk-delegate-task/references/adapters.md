# Adaptadores de agentes delegados

Cada adaptador dice cómo lanzar, leer el estado y recoger la salida de un agente. Para añadir uno (p. ej. Codex),
copia la estructura de la tabla y verifica cada flag con `--help` de la versión instalada antes de documentarla.

| Paso | opencode (verificado con v2.5) | Codex |
|---|---|---|
| Binario | `opencode` en PATH; en macOS con la app de escritorio, `/Applications/OpenCode.app/Contents/Resources/opencode-cli` | pendiente |
| Modelos | `opencode models` (con licencia Copilot: `github-copilot/<modelo>`) | pendiente |
| Modo `read` | `--agent delegate-review` (ver abajo); sin él, `--agent plan` | pendiente |
| Modo `write` | `--agent build` | pendiente |
| Lanzar | ver abajo | pendiente |
| Estado | eventos del fichero de salida; `opencode session list` | pendiente |
| Salida | ver abajo | pendiente |

## opencode

### Comprobar antes de lanzar

```bash
OC=$(command -v opencode || echo /Applications/OpenCode.app/Contents/Resources/opencode-cli)
"$OC" --version
"$OC" models | grep -i <modelo>          # que el modelo exista
cd <dir> && "$OC" debug agents | grep '"id"'   # que exista el agente (plan, build o uno propio)
```

Los subagentes de OpenCode (`mode: subagent`) no se pueden pasar a `run --agent`.

### Agente de delegación ligero (`delegate-review`)

Para delegar en modo `read` usa el agente primario `delegate-review` (`~/.config/opencode/agents/delegate-review.md`):
deniega todo salvo `read`, `grep`, `glob` y `git diff|show|log` (sin MCP, web, subagentes ni skills) y corta a 14
pasos. Medido en una revisión real con el mismo modelo: el contexto base pasa de ~51K a ~15K tokens por paso
y, con el diff en el prompt, la revisión baja de 12 pasos y 1,26M tokens (140K sin caché) a 5 pasos y 170K (42K sin
caché), con el mismo veredicto y 4 de los 6 hallazgos (el importante incluido). Si no existe, créalo con ese
frontmatter (`mode: primary`, `steps: 14`, lista `permissions` que deniega `*` y permite lo anterior).

La CLI se conecta al servicio de OpenCode en segundo plano: las variables `OPENCODE_CONFIG*` y
`OPENCODE_DISABLE_PROJECT_CONFIG` solo valen con `--standalone`, y con `--standalone` el proveedor `github-copilot`
responde 401 (las credenciales las tiene el servicio). Por eso el agente vive en la config global y no en un fichero
aparte.

### Lanzar

Desde el directorio de trabajo, en segundo plano, con el prompt en un fichero fuera del repositorio:

```bash
cd <dir> && "$OC" run --agent delegate-review --model <proveedor/modelo> --format json \
  --title "[review] <nº> → <tarea> · claude:${CLAUDE_CODE_SESSION_ID:0:8}" "$(cat <tmp>/prompt.md)" > <tmp>/out.jsonl 2> <tmp>/err.log
```

- No uses `--auto` en modo `read`: aprobaría permisos que piden confirmación.
- No uses `--worktree`: crea un worktree nuevo; el directorio ya lo has elegido tú.
- `--format json` escribe un evento JSON por línea; sin él, el texto sale formateado para terminal.
- Prepara el prompt en un fichero sin pasarlo por tu contexto: `gh pr diff <nº>` o
  `git diff <base>...HEAD` redirigido a `<tmp>/`, y compón ahí el prompt con el diff al final.
- El título sigue la nomenclatura de las sesiones hermanas y termina en ` · claude:<id8>`.

### Estado

Cada línea de `out.jsonl` tiene `type`, `timestamp` y `sessionID`:

- `step_start` / `step_finish`: un paso del modelo; `step_finish.part` trae `reason` (`tool-calls`, `stop`…),
  `cost` y `tokens`.
- `tool_use`: una herramienta; `part.tool` (`read`, `grep`, `shell`…), `part.state.status` y `part.state.input`.
  Revisa los `shell` en modo `read`: es donde se colaría una escritura.
- `text`: texto del modelo en `part.text`.

Último evento y herramientas usadas:

```bash
tail -n 1 <tmp>/out.jsonl | cut -c1-300
python3 -c "import json,sys,collections; print(collections.Counter(json.loads(l)['part'].get('tool') for l in open(sys.argv[1]) if '\"tool_use\"' in l))" <tmp>/out.jsonl
```

El proceso termina solo al acabar; su código de salida queda en `err.log` si lo añades (`; echo exit=$?`).

### Salida

Texto final: las partes `text` del último mensaje.

```bash
python3 - <tmp>/out.jsonl <<'EOF'
import json, sys
ev = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
texts = [e for e in ev if e.get("type") == "text"]
last = texts[-1]["part"]["messageID"] if texts else None
print("".join(e["part"].get("text", "") for e in texts if e["part"]["messageID"] == last))
cost = sum(e["part"].get("cost", 0) for e in ev if e.get("type") == "step_finish")
print(f"\n[pasos={sum(e.get('type')=='step_finish' for e in ev)} coste≈{cost:.2f}]", file=sys.stderr)
EOF
```

La sesión queda en el historial de opencode con el título dado: el usuario puede abrirla en la app para seguirla o
continuarla (`opencode run -s <sessionID>`).

## Codex (pendiente)

Añádelo cuando se use por primera vez: binario, flag de modelo, modo solo lectura (sandbox), formato de salida
legible por máquina y cómo continuar la sesión. Documenta solo flags comprobadas con su `--help`.
