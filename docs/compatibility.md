# Compatibilidad

Verificado el 2026-12-04 contra la documentación oficial y las versiones indicadas.

## Matriz

| Capacidad | Claude Code 2.1.322 (CLI) | Codex CLI 0.171.0-alpha.13.2 (app ChatGPT 26.1120) | OpenCode 2.4.3 (app de escritorio) |
|---|---|---|---|
| Skills globales | `~/.claude/skills/<n>/SKILL.md` (enlaces soportados) | `~/.agents/skills/<n>/SKILL.md` (enlaces soportados) | `~/.config/opencode/skills`, y también `~/.claude/skills` y `~/.agents/skills` |
| Instrucciones globales | `~/.claude/CLAUDE.md` con imports `@ruta` | `~/.codex/AGENTS.md` (sin imports; `AGENTS.override.md` la anula) | `~/.config/opencode/AGENTS.md`, `instructions` en `opencode.json(c)`, fallback a `~/.claude/CLAUDE.md` |
| Prioridad nativa de skills con el mismo nombre | personal > proyecto | no documentada (aparecen ambas) | la última registrada gana |
| Plugins con UI nativa (mods) | marketplace local `.claude-plugin/marketplace.json` + `claude plugin marketplace add <repo>` y `claude plugin install <p>@aitk --scope user` (escribe `extraKnownMarketplaces` y `enabledPlugins` en `settings.json`) | no aplica | no aplica |
| Verificación de descubrimiento | ficheros + `claude -p` | `codex debug prompt-input` (lista skills) | solo ficheros (sin comando oficial) |

## Limitaciones por plataforma

### Claude Code

- Plugins (mods): se gestionan solo con la CLI oficial `claude plugin …`; aitk no edita `settings.json` ni la caché de plugins. Verificado con Claude Code 2.1.322 (Claude Code) en un `CLAUDE_CONFIG_DIR` temporal: el marketplace de tipo `directory` lee el plugin del repositorio (`readFromFolder`) y `uninstall` deja `extraKnownMarketplaces` y `enabledPlugins` vacíos. Sin `claude` en PATH, `install` solo avisa con los comandos a ejecutar.

### Codex

- Las instrucciones se copian completas en `~/.codex/AGENTS.md` (sin imports), dentro de un bloque delimitado, para respetar `project_doc_max_bytes` (32 KiB).

### OpenCode

- Si `opencode.json(c)` tiene comentarios o comas finales, la CLI no lo reescribe: indica la línea a añadir en `instructions`.
- Sin `~/.config/opencode/AGENTS.md`, OpenCode también lee `~/.claude/CLAUDE.md` (que contiene la línea `@…` del bloque de Claude, inocua).
- No existe un comando oficial para listar skills.

## Uso del plan (`aitk usage`)

Verificado el 2026-12-13 con Claude Code 2.1.346 y los rollouts de Codex de esa fecha.

| Herramienta | Fuente | Estado |
|---|---|---|
| Claude Code | `session.measure` / `$.session.usage().rateLimits` de la API de mods (`kind` `five_hour`/`seven_day`, `percentUsed`, `resetsAt`), guardado por `plugins/aitk-usage`. Es lo mismo que recibe la statusline en `rate_limits`. | Documentado en los tipos de la API de mods y en la doc de statusline. Solo con suscripción y tras la primera respuesta. |
| Codex | Eventos `event_msg` de tipo `token_count` en `$CODEX_HOME/sessions/AAAA/MM/DD/rollout-*.jsonl` y en `$CODEX_HOME/archived_sessions/rollout-*.jsonl` (la app de escritorio archiva ahí sus hilos; se toma el rollout tocado más tarde): `payload.rate_limits.primary`/`secondary` con `used_percent`, `window_minutes` (300 / 10080) y `resets_at` (epoch s). | Formato interno, no documentado: si cambia, `aitk usage` muestra Codex sin datos en vez de fallar. |
| OpenCode | — | No expone el cupo del proveedor. |
| Copilot | `gh api /copilot_internal/user`: `quota_snapshots.premium_interactions.percent_remaining` y `unlimited`, `quota_reset_date` (verificado el 2026-12-14). | Endpoint interno de GitHub, sin documentar: si cambia o no hay `gh`, Copilot sale sin datos. |

## Sesiones vivas (`aitk sessions`)

Verificado el 2026-12-14 con Claude Code 2.1.345 y la app de escritorio de OpenCode.

| Herramienta | Fuente | Estado |
|---|---|---|
| Claude Code | `~/.claude/sessions/<pid>.json` (`pid`, `sessionId`, `cwd`, `name`, `status` `busy`/`waiting`/`idle`, `statusUpdatedAt` y, en la app de escritorio, `hostSessionId` `local_…`, que abre la sesión con `claude://code/continue?session=<id>`), `postTurnSummary` y `lastAssistantUuid` de `~/Library/Application Support/Claude/claude-code-sessions/*/*/<hostSessionId>.json` (tarea finalizada, verificado el 2026-12-15) y `gitBranch` y el último `tool_use` o texto del transcript `~/.claude/projects/<cwd con lo no alfanumérico en ->/<sessionId>.jsonl`. | Formato interno, no documentado. Un fichero de un proceso muerto se ignora. |
| OpenCode | `opencode.db` (SQLite, solo lectura): `session_v2` (`title`, `directory`, `model`, `time_busy`, `time_idle`, `idle_outcome` si existe, sin `parent_id` ni `time_archived`) y `session_part` (`type`, `data` en JSON). | Formato interno, no documentado; necesita `node:sqlite` (Node ≥ 22.13, experimental). Si falla, `sessions` lo indica y sigue con Claude. |

## Añadir un adaptador

1. Crea `src/adapters/<plataforma>.ts` implementando `Adapter` (`desired`, `environmentWarnings`, `limitations`).
2. Añádelo a `src/adapters/index.ts` y a `PLATFORMS` en `src/core/definitions.ts`.
3. Usa los tipos de elemento existentes (`symlink`, `file`, `block`, `json-array-entry`): el reconciliador ya gestiona backups, conflictos, idempotencia y desinstalación.
4. Añade detección en `src/core/detect.ts`, comprobaciones en `doctor.ts`/`validate.ts` y tests en `tests/adapters.test.ts` e `tests/install.test.ts`.
5. Documenta la fila en esta matriz con versión y fecha de verificación.
