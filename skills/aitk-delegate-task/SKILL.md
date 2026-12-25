---
name: aitk-delegate-task
description: "Cuando pidan «delega en opencode», «que lo haga Copilot», «pásaselo a otro agente», «que opencode revise…» o asignar una fase de una tarea a otro agente. Lanza el agente externo (hoy opencode; extensible a Codex) en el worktree indicado, con modo, prompt y modelo, espera leyendo su estado, recoge su salida, la valida y la devuelve al hilo."
---

# Delegar una fase en otro agente

## Propósito

Que el agente principal asigne una fase acotada de una tarea (revisar, explorar, implementar un paso) a otro agente
de línea de comandos, con otra licencia u otro modelo, sin perder el control: el principal fija el alcance, lanza,
espera, recoge el informe, lo valida y decide. El agente delegado nunca habla con el usuario ni publica nada.

## Cuándo usarla

- El usuario pide delegar en opencode, Copilot, Codex u «otro agente» una fase concreta.
- Una revisión independiente con otro modelo antes de abrir una PR.
- Una fase mecánica y bien acotada que el usuario quiere gastar en otra licencia.

## Cuándo no usarla

- Si eres un subagente o un agente delegado: no delegues en cadena.
- Para subagentes del propio agente (Agent en Claude Code, subagentes de OpenCode): usa su herramienta nativa.
- Si el agente destino no está instalado o autenticado: dilo y no lo sustituyas por otro sin preguntar.
- Para tareas que tocan producción, secretos, pagos o servicios externos.

## Metodología

### 1. Fijar el encargo

Antes de lanzar nada, deja claros cinco campos (pregunta solo lo que no se deduzca):

| Campo | Qué es | Por defecto |
|---|---|---|
| Agente | `opencode` (hoy); `codex` cuando exista su adaptador | `opencode` |
| Directorio | Worktree o carpeta donde trabaja. Debe existir y ser la rama correcta (`git -C <dir> branch --show-current`) | el actual |
| Modo | `read` (solo lectura; en opencode, agente `delegate-review`) o `write` (puede editar ficheros, nunca commit ni push) | `read` |
| Modelo | `proveedor/modelo` del agente destino | el configurado en el agente destino; si el usuario pide otro, el suyo |
| Prompt | Objetivo, alcance (rama base, commits, ficheros), criterios, formato de salida y prohibiciones | — |

El prompt es lo único que el agente delegado sabrá: escríbelo autocontenido. Cada paso del delegado reenvía todo el
contexto acumulado, así que lo que explore lo paga muchas veces: dale hecho lo que tú ya tienes calculado. Incluye siempre:

- Alcance exacto y ya resuelto: el diff completo pegado al final del prompt (no le pidas que ejecute `git diff` ni
  `gh`), la lista de ficheros tocados, los usos relevantes que ya hayas buscado y las reglas del proyecto aplicables
  por nombre. Nada de «revisa el proyecto».
- Presupuesto: un máximo de llamadas a herramientas (≈12 para una revisión: con 6 perdió hallazgos importantes) y leer rangos de líneas, no ficheros
  enteros.
- Criterios: los del proyecto (AGENTS.md, reglas, guías de estilo) y los que pida el usuario.
- Prohibiciones: sin commit, push, PR, comentarios en GitHub, cambios de rama ni instalación de dependencias; en
  modo `read`, sin editar ni crear ficheros.
- Formato de salida: solo un JSON compacto,
  `{"findings":[{"loc":"fichero:línea","sev":"…","problem":"…","fix":"…"}],"ac":{…},"tests":"…","blocked":[],"verdict":"…"}`.
- Sin tus conclusiones: si delegas una revisión, no le pases lo que crees que está mal.

### 2. Lanzar

Usa el adaptador del agente ([references/adapters.md](references/adapters.md)). Lánzalo en segundo plano con la
salida a un fichero del scratchpad o de un directorio temporal, nunca dentro del repositorio, y anota el comando,
el modelo, la hora de inicio y el id de sesión si el agente lo da.

Título de la sesión delegada: `<nomenclatura de las hermanas> · claude:<id8>`. La primera parte copia el formato de
las sesiones hermanas de la misma carpeta o grupo (prefijo entre corchetes, nº de ticket o PR, flecha, descripción
corta en español), p. ej. `[review] 42 → cabecera duplicada en móvil · claude:1a2b3c4d`; sin hermanas, usa el
prefijo que corresponda (`[dev]`, `[review]`…). `<id8>` son los 8 primeros caracteres del id de tu sesión (en Claude
Code, `$CLAUDE_CODE_SESSION_ID`; sin él, omite el sufijo). El sufijo va siempre al final: une la sesión delegada con
la que la lanzó.

Si la tarea tiene un relevo abierto (`aitk-brain`), anota en él el agente delegado y el siguiente paso.

### 3. Esperar leyendo el estado

- No hagas sondeos en bucle dentro de un turno: usa la notificación de fin del proceso en segundo plano o una
  espera con condición (p. ej. Monitor con `until`).
- Si tarda más de lo razonable para la fase (una revisión de un diff medio: ~15 min), lee el estado con el comando
  del adaptador; si está parado o en error, mátalo por su PID (solo ese proceso) y dilo.

### 4. Recoger y comprobar que no ha tocado nada

1. Extrae el texto final con el adaptador.
2. `git -C <dir> status --porcelain` y `git -C <dir> log -1 --format=%H` contra lo anotado antes de lanzar. En modo
   `read` cualquier cambio es un incumplimiento: no lo deshagas tú sin preguntar; repórtalo.
3. Si la salida está vacía, cortada o fuera de formato, relánzalo una vez con el prompt ajustado; si vuelve a fallar,
   márcalo BLOCKED.

### 5. Validar antes de devolver

El informe del agente delegado es una opinión, no una evidencia. Para cada hallazgo:

- Abre el fichero y la línea y confirma que existe y que el problema es real en el diff (no en código previo).
- Contrasta con las reglas del proyecto: descarta lo que contradiga una convención del repositorio.
- Clasifica: **confirmado**, **parcial** (real pero con otra causa o gravedad) o **falso positivo**, con el porqué en
  una línea.
- Añade lo que el delegado no vio solo si lo encuentras al validar, marcado como propio.

### 6. Devolver al hilo

Entrega al usuario la lista priorizada (bloquea → cambios menores → sugerencias) solo con lo confirmado y parcial,
con `fichero:línea` y propuesta, y aparte los falsos positivos descartados con su motivo. Indica agente, modelo y
duración. No apliques cambios sin el OK del usuario. Actualiza el relevo si lo hay (hecho, o
esperando el OK del usuario).

## Criterios de validación

- El agente se lanzó en el directorio y la rama pedidos, con el modo y el modelo anotados.
- En modo `read`, `git status` y `HEAD` están igual que antes de lanzar.
- Cada hallazgo devuelto tiene fichero y línea comprobados; los descartados llevan motivo.
- Evidencias: comando lanzado, ruta del fichero de salida y comprobación de git.

## Herramientas y alternativas

- Adaptadores y comandos: [references/adapters.md](references/adapters.md).
- Sin el binario del agente destino: BLOCKED; ofrece hacer la fase con un subagente nativo si el usuario quiere.

## Limitaciones

- El modo `read` de opencode deniega editar, pero un comando de shell podría modificar ficheros: por eso la
  comprobación de git del paso 4 es obligatoria.
- Los permisos que piden aprobación se rechazan en ejecución no interactiva: el agente puede quedarse sin una
  herramienta; lo verás en su salida.
- El coste y el límite de uso van contra la licencia del agente destino, no contra la tuya.
