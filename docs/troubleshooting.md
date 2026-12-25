# Resolución de problemas

## Estados de `status`

| Estado | Significado | Qué hacer |
|---|---|---|
| `ok` | Coincide con el manifiesto y el repositorio | — |
| `pending` | Existe en el repositorio pero no está instalado | `aitk sync` |
| `outdated` | Instalado, pero el repositorio cambió | `aitk sync` |
| `modified` | Alguien editó el fichero generado | Lleva el cambio a `config/` y `aitk sync --force` (hace backup) |
| `foreign` | En esa ruta hay algo que no es el enlace del toolkit | Revisa qué es; `--force` lo sustituye con backup |
| `broken-link` | El enlace apunta a una ruta que ya no existe (¿moviste el repo?) | `aitk sync` desde la nueva ubicación |
| `missing` | Se borró a mano | `aitk sync` |

## Conflictos con configuraciones existentes

La CLI nunca sobrescribe un fichero, enlace o bloque que no gestiona. Si ya tienes una skill con el mismo nombre (p. ej. `~/.claude/skills/aitk-debug`), verás `conflict`. Opciones:

- Conservar el tuyo: no hagas nada (el resto se instala igualmente).
- Sustituirlo: `aitk install --opencode --force`. Se mueve/copia a `~/.aitk/backups/<fecha>/…` y `uninstall` lo restaura.
- Instalar solo algunas skills: `aitk install --claude --skills aitk-debug,aitk-plan`.

## Restaurar backups

Cada ejecución que modifica algo ajeno guarda una copia en `~/.aitk/backups/<runId>/` con la misma ruta relativa al HOME (permisos `0600`). `uninstall` restaura automáticamente lo sustituido con `--force`. Para restaurar a mano:

```bash
ls ~/.aitk/backups/
cp ~/.aitk/backups/<runId>/.claude/CLAUDE.md ~/.claude/CLAUDE.md
```

Los backups pueden contener configuración sensible (p. ej. `opencode.jsonc`): bórralos cuando no los necesites.

## `opencode.json(c)` no se actualiza

Si tiene comentarios o comas finales la CLI no lo reescribe. Añade a mano:

```jsonc
"instructions": ["~/.aitk/generated/opencode/instructions.md"]
```

## Codex no aplica las instrucciones

- ¿Existe `~/.codex/AGENTS.override.md`? Codex lo usa en lugar de `AGENTS.md`.
- `codex debug prompt-input "ping"` muestra lo que ve el modelo (skills e instrucciones).
- `aitk doctor --deep` comprueba que todas las skills aparecen.

## `aitk: command not found`

`~/.local/bin` no está en `PATH`. Añade `export PATH="$HOME/.local/bin:$PATH"` a tu shell o usa `npm run aitk -- <comando>` desde el repositorio.

## Desinstalar por completo

```bash
aitk uninstall --all   # retira lo gestionado y restaura lo sustituido
rm -rf ~/.aitk         # opcional: manifiesto, backups y configuración local
```

El repositorio nunca se borra automáticamente.
