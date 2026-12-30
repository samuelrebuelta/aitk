# Flujos de trabajo

## Desarrollo habitual

Pide la tarea al agente principal. Cargará las skills del proyecto y, si faltan, las `aitk-*` que apliquen. aitk no define subagentes propios.

## «Revisa esta PR» / «Revisa los cambios de mi rama actual»

1. El agente usa `aitk-code-review`: fija base/head, lee las reglas del proyecto, analiza el impacto y elige dimensiones.
2. Ejecuta tests relevantes, y navegador o simulador si hay impacto de UI. Lo que no pueda ejecutar queda `BLOCKED`.
3. Devuelve el informe. No comenta en GitHub ni aprueba: eso lo decides tú.
4. Para revisar tu propio cambio con mirada independiente, abre una sesión nueva y pásale solo el alcance y los requisitos, no la conversación ni las conclusiones de quien lo implementó.
5. Si corriges algo, pide «revisa de nuevo lo corregido»: se repiten solo las validaciones afectadas.

## «Revisa esta pantalla mediante navegador»

El agente usa `aitk-browser-testing`: arranca la app en local, comprueba que la versión es la del código, navega, revisa consola/red y captura evidencias. Reutiliza la misma sesión para UX, accesibilidad y SEO (`aitk-ui-review`).

## «Revisa la UX y la accesibilidad» / «Comprueba el impacto SEO»

`aitk-ui-review` cubre tres dimensiones en la misma sesión de navegador o simulador y marca SKIPPED las que no aplican:

- **UX y visual**: la app renderizada frente al sistema de diseño, diseños de referencia (p. ej. Figma) o la rama base.
- **Accesibilidad**: análisis estático, automático (axe, Lighthouse si están disponibles) y comprobaciones manuales (teclado, foco, lector de pantalla). Nunca afirma conformidad WCAG solo por pasar herramientas automáticas.
- **SEO técnico**: solo en páginas públicas indexables. Compara HTML inicial (`curl`) con el DOM renderizado, metadatos, códigos HTTP y renderizado SSR.

## «Esto falla y no sé por qué» / «Hazme un plan» / «Prepara la PR»

- `aitk-debug`: reproduce de forma determinista, acota, prueba una hipótesis cada vez, corrige la causa y deja un test de regresión.
- `aitk-plan`: plan corto por pasos verificables antes de un cambio grande; para decisiones con alternativas remite a `aitk-architecture`.
- `aitk-pr`: junta los commits `wip:`, comprueba que tests y lint pasan y redacta la descripción. No hace push ni abre la PR sin que lo pidas.

## «Diseña la arquitectura de esta funcionalidad» / «Investiga este problema de rendimiento»

- `aitk-architecture`: opciones (incluida la mínima), comparativa, recomendación, plan y ADR si la decisión es duradera.
- `aitk-performance`: mide antes de proponer, separa lo demostrado de las hipótesis y deja un plan de verificación.

## «Monta el setup IA de este repo» / «Audita el contexto IA»

`aitk-context-setup` prepara o evalúa la arquitectura de contexto del repositorio en el que estés trabajando (independiente de aitk):

- **Inicializar**: proyecto nuevo o casi sin contexto (`AGENTS.md` como fuente común, `CLAUDE.md` mínimo, mapa de contexto y conocimiento verificado).
- **Adoptar**: proyecto existente sin setup IA (reutiliza su documentación y conecta los puntos de entrada sin duplicar).
- **Actualizar**: reconcilia un setup existente con cambios nuevos.
- **Auditar**: evalúa la madurez y propone mejoras sin escribir ficheros.

## AI Brain: relevo entre sesiones y agentes (Notion)

`aitk-brain` permite que una tarea de varios pasos sobreviva a límites de cupo o de contexto y a cambios de herramienta (por ejemplo, empezar en Claude Code y seguir en Codex u OpenCode). El cerebro es una sola base, «Relevos», con una fila por tarea viva; lo cerrado vive en la PR, el ticket y git. Se usa cuando lo pides o cuando la tarea modifica código y puede no acabar en la sesión, y es trabajo de la sesión principal.

1. **Montarlo** («monta el cerebro»): crea o comprueba la página «AI Brain», la base «Relevos» con sus plantillas y la vista «Abiertos», y la «Agent Operating Guide». Si algo ya existe y es distinto, enseña el cambio antes de aplicarlo. Esquema completo en [skills/aitk-brain/references/esquema.md](../skills/aitk-brain/references/esquema.md).
2. **Al empezar una tarea larga**: busca en la vista «Abiertos» la fila de su `Repo` (`owner/nombre`) y `Rama`; si no hay, la crea en estado `Activo`.
3. **Durante el trabajo**: tras cada paso, commit `wip: <paso>`, reescribe el relevo con el estado actual (sin ir añadiendo avances) y ejecuta `aitk usage`. Si la tarea espera algo de ti, estado `Esperando` y en «Qué espera» lo que tienes que hacer.
4. **Al ceder** («deja el relevo», o cuando `aitk usage` o el plugin `aitk-usage` avisan: 5 h ≥85 %, semanal ≥95 %): commit `wip:` si no rompe la rama, siguiente paso concreto, comandos de verificación y estado `Cedido`.
5. **Al retomar** («retoma», «continúa donde lo dejó…»): lee el relevo, lo contrasta con `git log`, `git status` y `git diff` (manda git) y sigue por «Siguiente paso».
6. **Al cerrar** (PR abierta o mergeada, o descartada): recuerda juntar los commits `wip:` y manda la fila a la papelera.
7. **«¿Qué tengo pendiente?»** lista la vista «Abiertos»; **«limpia el cerebro»** propone borrar los relevos parados más de 30 días.

**Relevo de proyecto**: una sesión que coordina varias tareas lleva su propia fila, «Proyecto · <nombre>», con el objetivo, las decisiones comunes y una línea por tarea que enlaza su relevo, su ticket o su PR. Así puedes cerrarla en un hito y decir en una nueva «retoma el relevo del webview».

Para que el agente no busque la base en cada sesión, guarda sus referencias en `~/.aitk/config.local.yaml` y ejecuta `aitk sync`; se añaden a las instrucciones globales (la clave antigua `relevo:` se sigue leyendo):

```yaml
brain:
  abiertos: view://…      # vista «Abiertos» de Relevos
  relevos: collection://… # data source de Relevos
```

Sin MCP de Notion, `aitk-brain` avisa y deja el relevo en el chat, nunca en el repositorio.

## Sesiones vivas y consumo (`aitk sessions`, `aitk usage`)

`aitk sessions` lista las sesiones de agentes de este equipo, primero las que esperan, después las que trabajan y al final las libres, con repositorio, rama, nombre y última acción. Con `--json` da los mismos datos para un panel o una tarea programada.

- **Claude Code:** `~/.claude/sessions/<pid>.json` (estado `busy`, `waiting` o `idle`; se descartan los procesos muertos) y el final del transcript en `~/.claude/projects/<cwd codificado>/<sessionId>.jsonl` para la rama y la última acción. Las sesiones de la app de escritorio traen `hostSessionId` (`local_…`): un panel las abre en la app con `claude://code/continue?session=<hostSessionId>`. Una sesión libre lleva `done: true` (en texto, «finalizada») si el resumen que guarda la app del último turno dice `completed` y no deja nada pendiente de ti; en las sesiones de terminal no hay esa señal y salen como libres.
- **OpenCode:** su base `opencode.db` (en `$XDG_DATA_HOME/opencode` o `~/.local/share/opencode`), en solo lectura con `node:sqlite`: tablas `session_v2` (`time_busy`/`time_idle`) y `session_part` (última herramienta o texto; una pregunta pendiente cuenta como «esperando»). Sin proceso de OpenCode en marcha, ninguna sesión cuenta como «trabajando». Lleva `done: true` si está libre y su último turno acabó bien (`idle_outcome` `succeeded`); interrumpida o con error sale como libre. Su servidor local sirve la UI, no una API usable.

`aitk usage` añade a Claude y Codex el cupo mensual de peticiones premium de **Copilot** (el proveedor de OpenCode), con `gh api /copilot_internal/user` y la cuenta activa de `gh`; avisa a partir del 95 %. Es un endpoint interno de GitHub sin documentar: si cambia, `usage` lo muestra como «sin datos» y el resto sigue funcionando.

## «¿Cómo voy de contexto?»

- **Diagnóstico:** `aitk-context-check` explica qué llena el contexto de la sesión y recomienda seguir, compactar, abrir otra o recortar algo. No cambia nada por su cuenta. En Claude Code recibe la medición del plugin `aitk-context`; en Codex y OpenCode, no.
- **Panel** *(solo Claude Code)*: `/aitk-context-panel` enseña el porcentaje usado, cuánto es fijo y cuánto conversación, y lo que creció el último turno. No gasta tokens. Ver [plugins/aitk-context/README.md](../plugins/aitk-context/README.md).

## Repetir solo lo necesario

Tras corregir hallazgos, el agente repite únicamente las validaciones afectadas por el cambio; no vuelve a revisarlo todo.
