# aitk-context

Plugin de Claude Code que mide lo que ocupa el contexto de la sesión. Tiene dos salidas:

| Quieres | Usa | Gasta tokens |
|---|---|---|
| Verlo de un vistazo | `/aitk-context-panel`, el panel de este plugin | No |
| Que te explique qué hacer | `/aitk-context-check` o «¿cómo voy de contexto?», una skill de aitk | Sí, es una respuesta del modelo |

La skill vive en [skills/aitk-context-check](../../skills/aitk-context-check/SKILL.md). No puede leer el uso del contexto por sí sola: cuando se carga, este plugin añade la medición al final de su texto. Funciona aunque el panel no esté abierto.

## El panel

- **Estado:** porcentaje usado, cuánto es fijo (se envía siempre) y cuánto conversación, lo que creció el último turno y a cuántos tokens compacta Claude Code. Fijo y conversación suman siempre el total.
- **«¿Cómo lo mejoro?»:** deja `/aitk-context-check` escrito en el prompt, sin enviarlo.
- **Detalle plegado:** la conversación por herramienta y lo fijo por origen, con enlaces a los ficheros.

| Origen | Qué incluye |
|---|---|
| Tuyo | `~/.claude`, aitk, `CLAUDE.local.md` y memoria automática |
| Repositorio | `CLAUDE.md`/`AGENTS.md`, `.claude/skills` y `.claude/agents` |
| Plugins y MCP | skills y agentes de plugins, y herramientas MCP ya cargadas |
| Claude y organización | system prompt, herramientas y skills integradas, políticas y lo que el motor cuenta sin detallar |

No se abre solo. Una vez abierto, se actualiza al terminar cada turno, al compactar y con «Actualizar».

## Cómo funciona

Lee el desglose de `/context` con `$.session.usage({ breakdown: 'summary' })`, una estimación local que no llama a la API. La medición llega a la skill con el evento `skill.prompt`.

- `hooks/context.ts`: funciones puras que agrupan los datos y redactan la medición.
- `hooks/register.tsx`: eventos y panel.

## Desarrollo

```bash
claude plugin validate plugins/aitk-context
claude plugin test plugins/aitk-context
claude --plugin-dir plugins/aitk-context   # probar sin reinstalar
```
