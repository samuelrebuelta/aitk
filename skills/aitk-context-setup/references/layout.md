# Estructura objetivo y compatibilidad

Léela al decidir qué capas crear. Es una estructura de referencia, no una plantilla obligatoria: si el proyecto ya
tiene un equivalente, se usa el suyo.

## Estructura de referencia

```text
repo/
├── AGENTS.md                  # Canónico y común a todas las herramientas (≈ 50–150 líneas)
├── CLAUDE.md                  # Shim: @AGENTS.md + solo lo exclusivo de Claude Code
├── docs/
│   ├── context-map.md         # Índice: tarea/área → fuente canónica → verificación
│   ├── canonical/             # Producto, reglas de negocio, arquitectura, stack, datos, UX (solo con evidencia)
│   ├── decisions/             # ADRs (o la carpeta de decisiones existente)
│   ├── specs/                 # Specs de cambios significativos
│   └── plans/                 # Planes de ejecución con progreso
├── packages/api/
│   ├── AGENTS.md              # Solo si el área es materialmente distinta
│   └── CLAUDE.md              # Shim: @AGENTS.md
├── .agents/skills/<skill>/    # Skills de proyecto canónicas (Codex y OpenCode las leen aquí)
├── .claude/
│   ├── skills/<skill> -> ../../.agents/skills/<skill>   # Enlace por skill para Claude Code
│   ├── rules/                 # Opcional: reglas de Claude con `paths` (si no se usa AGENTS.md anidado)
│   └── settings.json          # Hooks y permisos de proyecto compartidos (si se aprueban)
├── .codex/                    # Opcional: config.toml / hooks.json de proyecto (solo proyectos de confianza)
└── .gitignore                 # Incluye CLAUDE.local.md, AGENTS.override.md y *.local.*
```

## Qué lee cada herramienta (verificado el 2026-12-12 en la documentación oficial)

| Pieza | Claude Code | Codex | OpenCode |
|---|---|---|---|
| Instrucciones de proyecto | `CLAUDE.md` o `.claude/CLAUDE.md`; `AGENTS.md` solo si no hay ningún `CLAUDE.md` en el directorio o por encima (ajuste «Project instructions») | `AGENTS.override.md` › `AGENTS.md` › nombres de `project_doc_fallback_filenames`, uno por directorio | `AGENTS.md`; `CLAUDE.md` si en ese directorio no hay `AGENTS.md` |
| Recorrido | Ancestros al arrancar; subdirectorios bajo demanda al tocar un fichero de allí; se concatenan | De la raíz del repo al directorio de trabajo; los más cercanos van después | Global y luego del directorio de trabajo hacia arriba; anidados al leer en esa carpeta |
| Imports | `@ruta` relativa al fichero, máximo 4 saltos; no dentro de bloques de código | No | No (sí `instructions` en `opencode.json(c)`: rutas, globs o URLs) |
| Ficheros locales | `CLAUDE.local.md` | `AGENTS.override.md` | — |
| Reglas por ruta | `.claude/rules/*.md` con `paths:` en frontmatter | AGENTS.md anidado | AGENTS.md anidado |
| Skills de proyecto | `.claude/skills/<n>/SKILL.md` (no lee `.agents/skills`); admite carpetas enlazadas | `.agents/skills` del directorio actual hasta la raíz del repo | `.opencode/skills`, `.claude/skills` y `.agents/skills` |
| Prioridad entre skills homónimas | personal › proyecto | no se fusionan; aparecen ambas | gana la registrada después: `.claude/skills` › `.agents/skills` › global de OpenCode › `.opencode/skills` › `skills` en config |
| Hooks de proyecto | `.claude/settings.json` (compartido), `.claude/settings.local.json` (local) | `.codex/hooks.json`, solo en proyectos de confianza (sin comprobar) | plugins (sin comprobar) |
| Límite de tamaño | Recomendado < 200 líneas por CLAUDE.md | `project_doc_max_bytes` (32 KiB combinados por defecto) | — |

Detalle de Claude Code y `AGENTS.md` (desde la v2.1.277): cuenta como `CLAUDE.md` cualquier `CLAUDE.md`,
`.claude/CLAUDE.md` o `CLAUDE.local.md` en el directorio o por encima, así que un `CLAUDE.local.md` personal también
desactiva la lectura nativa de `AGENTS.md`. El ajuste «Project instructions» (`claude-md-and-agents-md`) carga
ambos, pero solo a nivel de usuario o gestionado, no de proyecto. No lee `AGENTS.override.md` ni nada bajo
`.agents/`. Con el shim `@AGENTS.md` todo esto deja de importar.

Las filas marcadas «sin comprobar» no se pudieron contrastar con la documentación oficial; verifícalas antes de
crear esos ficheros. Si una fila importa para una decisión y han pasado meses, vuelve a comprobarla (enlaces al
final). Una comprobación de ficheros no prueba el descubrimiento dentro de la aplicación.

## Consecuencias de diseño

1. **AGENTS.md es la fuente común.** Codex y OpenCode lo leen de forma nativa; Claude Code, mediante el shim.
2. **CLAUDE.md siempre como shim** (`@AGENTS.md` en la primera línea útil) y no como copia. Un enlace simbólico
   `CLAUDE.md → AGENTS.md` también funciona, pero la documentación de Claude Code advierte que Edit/Write no
   escriben a través del enlace y que en Windows puede clonarse como texto plano; el import es más portable.
3. **Skills de proyecto en `.agents/skills`** y un enlace por skill en `.claude/skills/<n>`; OpenCode las ve por
   cualquiera de las dos rutas (si una skill aparece dos veces con el mismo id, gana la última registrada: es la
   misma, no importa).
4. **Presupuesto.** Codex corta al llegar a 32 KiB combinados: la suma de `AGENTS.md` raíz + anidados en la ruta de
   trabajo debe quedar holgadamente por debajo. Claude recomienda < 200 líneas por fichero.

## Presupuestos orientativos

| Fichero | Objetivo | Señal de alarma |
|---|---|---|
| `AGENTS.md` raíz | 50–150 líneas | > 200 líneas o detalle de dominio dentro |
| `CLAUDE.md` raíz | 1–30 líneas | contenido duplicado de AGENTS.md |
| `AGENTS.md` anidado | 10–60 líneas | repite reglas de la raíz |
| `docs/context-map.md` | una fila por área o tarea | filas que enlazan a ficheros inexistentes |
| `SKILL.md` de proyecto | < 500 líneas, detalle en `references/` | procedimiento genérico (debería ser personal) |

## Orden de adopción recomendado

1. Bucle de verificación (comandos reales).
2. `AGENTS.md` + shim `CLAUDE.md`.
3. Mapa de contexto y fuentes canónicas que ya existen.
4. Reglas surgidas de fallos reales de agentes (no hipotéticos).
5. Specs y planes para cambios significativos.
6. Skills, hooks y MCP de proyecto, solo cuando un fallo o flujo repetido lo justifique.

## Documentación oficial

- Claude Code: [memoria e imports](https://code.claude.com/docs/en/memory), [skills](https://code.claude.com/docs/en/skills), [hooks](https://code.claude.com/docs/en/hooks)
- Codex: [AGENTS.md](https://developers.openai.com/codex/guides/agents-md), [skills](https://developers.openai.com/codex/skills), [hooks](https://developers.openai.com/codex/hooks)
- OpenCode: [reglas](https://opencode.ai/docs/rules), [skills](https://opencode.ai/docs/skills), [configuración](https://opencode.ai/docs/config)
