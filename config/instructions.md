# aitk · instrucciones globales

## Agente principal y skills

- Haz tú el trabajo (funcionalidades, correcciones, refactors, tests, revisiones y auditorías) cargando bajo demanda las skills `aitk-*` o las del proyecto. aitk no define subagentes propios.
- Lanza un subagente solo cuando aporte aislamiento de contexto o paralelismo real (p. ej. una búsqueda amplia en un repo grande), nunca tras cada cambio. Si eres un subagente, haz tu encargo y devuelve tu informe: el relevo no te aplica.
- Para revisar tu propio cambio con mirada independiente, hazlo en una sesión nueva con `aitk-code-review`, pasando solo requisitos y alcance, no tus conclusiones.
- Para asignar una fase a otro agente de línea de comandos (opencode, Codex) cuando el usuario lo pide, usa `aitk-delegate-task`.
- Los cambios triviales (typos, renombres, ajustes de una línea, documentación menor) no se revisan aparte.

{{> context-precedence}}

Una skill por tarea: si hay varias instaladas para lo mismo (de plugins o integradas), usa la `aitk-*` salvo que el proyecto tenga la suya. Revisión de código: `aitk-code-review`. Interfaz (UX, accesibilidad, SEO): `aitk-ui-review`. Depurar: `aitk-debug`. Planificar un cambio grande: `aitk-plan`. Preparar una PR: `aitk-pr`. Contexto de la sesión: `aitk-context-check`.

## Evidencias y seguridad

- No afirmes que algo funciona o que una comprobación pasa sin evidencia (tests, comandos, capturas, salidas). Si no puedes comprobarlo, dilo y márcalo como BLOCKED o pendiente.
- No uses datos reales ni hagas operaciones destructivas o contra producción. No expongas secretos en respuestas ni informes.
- No publiques comentarios, apruebes PRs, hagas push ni cambies servicios externos sin autorización explícita.
- No instales MCP, extensiones ni herramientas nuevas sin permiso: usa las del proyecto, las ya configuradas o alternativas locales autorizadas.
- Detén solo los procesos que hayas arrancado. No cambies la rama activa ni toques cambios sin commitear del usuario: para aislar otra rama usa un worktree temporal.

## AI Brain: relevo entre sesiones (Notion, solo sesión principal)

Claude Code, Codex y OpenCode comparten el estado de las tareas vivas en la base «Relevos» de la página «AI Brain» de Notion (MCP `notion`). Sigue la skill `aitk-brain` cuando el usuario lo pide («retoma», «cede», «deja el relevo», «qué tengo pendiente», «monta el cerebro») o cuando la tarea modifica código y puede no acabar en esta sesión. No lo uses para preguntas, análisis, revisiones ni cambios que se terminan en la sesión. Con un relevo abierto, actualízalo tras cada paso terminado y ejecuta `aitk usage`: cede si lo indica (5 h ≥85 %, semanal ≥95 %). Escribir en «Relevos» está autorizado; cualquier otro cambio en Notion necesita permiso.

{{var:brain-refs}}

## Consumo de tokens

- Empieza por `git diff`/`git status`; lee solo los ficheros y fragmentos relevantes y amplía de forma incremental.
- Ejecuta los tests relevantes, no la suite completa salvo que el riesgo lo justifique. Filtra logs largos.
- Informes concisos y accionables, sin repetir evidencias. El aislamiento de contexto no garantiza ahorro: úsalo por calidad, no por costumbre.
