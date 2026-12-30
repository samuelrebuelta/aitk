---
name: aitk-brain
description: "Cuando digan «monta el cerebro», «retoma», «continúa donde lo dejó Claude/Codex/opencode», «cede», «deja el relevo», «qué tengo pendiente» o «limpia el cerebro», o al empezar, pausar o cerrar una tarea larga. Monta y mantiene «AI Brain» en Notion: una base «Relevos» con el estado de cada tarea para que otra sesión u otro agente continúe, contrastado con git."
---

# AI Brain

## Propósito

Que una tarea de varios pasos sobreviva a que una sesión se quede sin cupo o sin contexto, o a cambiar de agente
(Claude Code, Codex, opencode): la siguiente sesión encuentra en Notion qué se hizo, por qué y cuál es el siguiente
paso, y lo contrasta con git antes de seguir. El cerebro es **una sola base, «Relevos»**, con una fila por tarea viva.
Lo cerrado vive en la PR, el ticket y git: la fila se borra al cerrar.

Un relevo puede pertenecer a un proyecto (propiedad Proyecto). Si una sesión coordina varias tareas del mismo
proyecto, lleva además su propia fila, el [relevo de proyecto](#relevo-de-proyecto), que enlaza los de cada tarea.

## Cuándo usarla

- «Monta el cerebro» o no hay referencias del cerebro en tus instrucciones: [Setup](#setup).
- «Retoma», «continúa donde lo dejó …», «sigue con el relevo», «retoma el relevo del webview».
- «Cede», «deja el relevo», o vas a parar con una tarea a medias.
- Al empezar una tarea que modifica código y puede no acabar en la sesión.
- «¿Qué tengo pendiente?»: lista la vista «Abiertos» agrupada por Estado.
- «Limpia el cerebro»: [Mantenimiento](#mantenimiento).

## Cuándo no usarla

- Preguntas, análisis, revisiones y otras tareas de solo lectura, o cambios que se terminan en la misma sesión.
- Si eres un subagente: el relevo es de la sesión principal.
- Para conocimiento duradero de un proyecto: va al repositorio (AGENTS.md, docs). Preferencias del usuario: Notion Memory.
- Sin MCP de Notion: dilo y deja el relevo en el chat; nunca en el repositorio.

## Reglas de Notion

- Lee siempre la vista «Abiertos» en modo view (`mode: "view"`, `filter_properties: "visible"`). No uses SQL ni el
  modo rows: en planes sin Business comparten un cupo de todo el espacio de trabajo y Notion los bloquea un rato.
- Si tus instrucciones traen las «Referencias de Notion», úsalas directamente: no busques ni leas la base.
- Nada de secretos, tokens, datos personales de terceros ni bloques de código largos.
- Escribir en «Relevos» está autorizado para este protocolo; cualquier otro cambio en Notion necesita permiso.

## Setup

Crea lo que falte y no toques lo que ya existe sin enseñar antes el cambio. Esquema, plantilla, vista y texto de la
guía en [references/esquema.md](references/esquema.md).

1. Busca la página «AI Brain» (búsqueda de Notion por título). Si no existe, pregunta dónde crearla (por defecto,
   página privada en la raíz).
2. Dentro, la base «Relevos». Si existe, compara su esquema con el de referencia y enseña al usuario la diferencia
   (propiedades que faltan, sobran o cambian) antes de aplicarla. Si no existe, créala con el esquema de referencia.
3. Las plantillas «Nuevo relevo» y «Relevo de proyecto» y la vista «Abiertos» (tabla, Estado distinto de Cerrado, por Actualizado
   descendente), si faltan.
4. La página «Agent Operating Guide» con el texto de referencia. Si ya existe y es distinta, enseña el diff y pide OK.
5. Pide al usuario que guarde las referencias en `~/.aitk/config.local.yaml` y ejecute `aitk sync`:
   ```yaml
   brain:
     abiertos: view://…        # vista «Abiertos»
     relevos: collection://…   # data source de Relevos
   ```
6. Comprueba: crea una fila de prueba, léela en la vista «Abiertos» y mándala a la papelera.

## Protocolo

Si el proyecto tiene su propio procedimiento de planes o traspaso (p. ej. `docs/plans/`), manda ese.

### Localizar

1. `git remote get-url origin` (normalizado a `owner/nombre`) y `git branch --show-current`.
2. En la vista «Abiertos», quédate con la fila de ese Repo y Rama. No abras páginas que no necesitas.
3. Si te piden un proyecto por su nombre («retoma el relevo del webview»), busca la fila «Proyecto · <nombre>». Si no
   la hay, busca ese nombre en las tareas: con una sola coincidencia, sigue con ella; con varias, pregunta cuál.
4. Si no hay y la tarea es larga, crea una con la plantilla «Nuevo relevo»: Tarea, Repo, Rama, Agente, Sesión,
   Estado Activo. Si es de un proyecto, rellena Proyecto y, si ese proyecto tiene relevo, añade allí su línea.

### Retomar

1. Si está Activo y Actualizado hace menos de 30 minutos, pregunta: puede haber otra sesión trabajando.
2. Lee la página completa y contrástala con git: `git log --oneline -10`, `git status` y `git diff <Último commit>`.
   Si no cuadran, manda git y anota la discrepancia.
3. Marca Estado Activo, tu nombre en Agente y tu sesión en Sesión.
4. Resume al usuario en tres líneas dónde está la tarea y empieza por «Siguiente paso».

### Durante el trabajo

Tras cada paso terminado: commit `wip: <paso>` en la rama y **reescribe** el relevo para que cuente solo el estado
actual:

- Lee la página y sustituye el contenido de sus secciones. No añadas secciones con fecha, «Avance» ni «sustituye a lo
  anterior»: borra lo que ya no es cierto. El histórico está en git, la PR o el informe de la tarea; enlázalo.
- Hecho: lo que hace falta saber para seguir, no una línea por commit. Decisiones: las vigentes, con su porqué.
- El siguiente paso va solo en la propiedad Siguiente paso, no en el cuerpo. Actualiza también Último commit.
- Dos o tres líneas por sección, sin copiar código ni logs. Si el usuario escribió algo en la página, consérvalo.

Después ejecuta `aitk usage`: si dice
`→ cede el relevo` (5 h ≥85 %, semanal ≥95 %; en Claude Code avisa también el plugin `aitk-usage`), cede ya salvo
que te quede una acción corta.

Si la tarea queda esperando al usuario (un OK, una credencial, una decisión), Estado Esperando y en Qué espera
exactamente lo que tiene que hacer.

### Ceder

1. Commit `wip:` si el código compila o al menos no rompe la rama; si no, anota en Bloqueos qué falta.
2. Siguiente paso: una acción concreta («medir LCP de la PDP con la galería en diferido»), no un resumen.
3. Cómo verificar: comandos reales.
4. Si cedes por el cupo, anota qué herramienta se quedó sin él y cuándo se reinicia, y sugiere la que tenga margen
   según `aitk usage`. Para lanzar otro agente CLI en la misma rama, `aitk-delegate-task`.
5. Estado Cedido y da al usuario el enlace del relevo.

### Cerrar

Cuando la tarea termina (PR abierta o mergeada, o descartada): recuerda juntar los commits `wip:` antes de la PR
(`aitk-pr`), comprueba que lo que importa está en la PR o el ticket y manda la fila a la papelera. Sin herramienta
de papelera, Estado Cerrado y avisa al usuario. Si su proyecto tiene relevo, antes marca allí su línea como hecha y
cambia el enlace del relevo por el de la PR o el ticket: el del relevo deja de servir en la papelera.

## Relevo de proyecto

Para una sesión que coordina varias tareas o ramas de un proyecto: permite cerrarla y seguir en una nueva. Con una
sola tarea no hace falta, basta su relevo.

- **Fila**: en «Relevos», con la plantilla «Relevo de proyecto». Tarea «Proyecto · <nombre>», Proyecto enlazado, Repo,
  Rama y Último commit vacíos. Una por proyecto. Si el proyecto no está en la base que enlaza la propiedad Proyecto,
  pregunta antes de crearlo allí.
- **Contenido**: objetivo, decisiones que afectan a varias tareas y una lista con una línea por tarea: enlace a su
  relevo (al ticket si no ha empezado, a la PR si está hecha) y, si la hay, de qué depende. El estado, los commits y
  las pruebas de cada tarea se quedan en su relevo; no los copies.
- **Quién escribe**: la sesión coordinadora. Las sesiones de las tareas solo tocan su línea.
- **Durante el trabajo**: reescríbelo al cerrar una tarea, al tomar una decisión común o al cambiar el orden.
- **Ceder**: en un hito o tras la primera compactación de la sesión, además de por cupo. Siguiente paso dice con qué
  tarea seguir. No lleva commit `wip:`; las tareas que lleves tú se ceden en su propio relevo.
- **Retomar**: como cualquier relevo, pero en lugar de con una rama contrástalo con las filas de «Abiertos» de ese
  Proyecto y con el estado de las PR enlazadas. Abre el relevo de una tarea solo cuando vayas a trabajar en ella.
- **Cerrar**: cuando no quedan tareas. Antes, propón al usuario dónde guardar las decisiones que deban durar (docs del
  repositorio o la página del proyecto).

## Mantenimiento

«Limpia el cerebro»: en la vista «Abiertos», lista los relevos Cedidos o Esperando sin tocar desde hace más de 30
días con su último commit y si su rama sigue existiendo (`git ls-remote --heads origin <rama>` si estás en ese repo).
Un relevo de proyecto no tiene rama: es candidato si no quedan filas abiertas de su Proyecto ni tareas por empezar.
Propón cuáles mandar a la papelera y aplica solo los que el usuario apruebe.

## Criterios de validación

- La siguiente sesión puede continuar leyendo solo el relevo y git, sin la conversación anterior.
- Siguiente paso es una acción concreta y verificable.
- La página cuenta el estado actual: sin entradas con fecha ni pasos ya superados.
- Como mucho una fila por Repo y Rama y un relevo de proyecto por Proyecto; ninguna fila de una tarea cerrada.
- Al terminar, informa del enlace del relevo, el último commit, el estado y el siguiente paso.

## Herramientas y alternativas

- MCP `notion`: búsqueda, fetch, consulta en modo view, creación y actualización de páginas y bases, papelera.
- git para el estado real del código; `aitk usage` y `aitk sessions` para cupo y sesiones vivas.

## Limitaciones

- Una sesión que agota su cupo se corta sin poder escribir: por eso se actualiza tras cada paso y se cede al 85 %.
- Dos sesiones en la misma rama se pisan: usa worktrees y ramas distintas para trabajo en paralelo.
- Leer Notion consume tokens: lee la vista «Abiertos» y abre solo la página necesaria.
