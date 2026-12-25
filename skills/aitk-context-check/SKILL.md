---
name: aitk-context-check
description: "Cuando pregunten «¿cómo voy de contexto?», «¿qué ocupa el contexto?», «¿sigo aquí o abro otra sesión?» o por qué la sesión va lenta, cara o se le olvidan cosas. Explica en lenguaje natural el estado del contexto de la sesión actual y qué hacer para mejorarlo. Para auditar los ficheros de contexto de un repositorio usa aitk-context-setup."
---

# Diagnóstico del contexto de la sesión

## Propósito

Decir en pocas líneas si la sesión va bien de contexto, qué lo está llenando y qué merece la pena hacer ahora. Cuenta
lo que los números no dicen: tú conoces la conversación y sabes si lo que ocupa sigue sirviendo.

## Cuándo usarla

- «¿Cómo voy de contexto?», «¿qué me está ocupando tanto?», «¿compacto o abro otra sesión?».
- El usuario nota que la sesión va lenta, gasta mucho o repite errores ya corregidos.

## Cuándo no usarla

- Montar o auditar `AGENTS.md`, `CLAUDE.md` y skills de un repositorio: `aitk-context-setup`.
- Pasar una tarea a otra sesión: `aitk-brain`. Límites del plan (5 h y semanal): `aitk usage`.

## Metodología

### 1. Parte de la medición

En Claude Code, el plugin `aitk-context` añade al final de esta skill la sección «Medición de esta sesión». Úsala tal
cual: no la recalcules ni leas ficheros para comprobarla. Si no está, dilo en una línea, pide al usuario la salida de
`/context` y limita el diagnóstico a lo que sepas de la conversación. No inventes cifras.

### 2. Juzga la conversación

Repasa lo que ya tienes en contexto, sin abrir nada:

- ¿Sigue siendo una sola tarea o ya son varias sin relación?
- ¿Qué ocupa y ya no hace falta? (logs, ficheros leídos enteros, caminos descartados)
- ¿Queda trabajo que depende de lo hablado, o la tarea está terminada?
- ¿Se están repitiendo correcciones? Falta una regla escrita, no más contexto.

### 3. Elige qué recomendar

Como mucho tres acciones, de mayor a menor efecto. Los porcentajes orientan, no obligan.

| Situación | Recomendación |
|---|---|
| Tarea terminada o cambio de tema | Sesión nueva (`/clear`); es mejor que compactar |
| Misma tarea, conversación grande y más del 60 % usado | `/compact` con lo que debe conservar; escríbele la frase completa |
| Tarea larga a medias que seguirá otra sesión | Dejar el relevo con `aitk-brain` |
| Pesan los resultados de Read, Bash o Grep | Leer por rangos, filtrar la salida; búsquedas amplias, en un subagente |
| Un servidor MCP cargado que aquí no se usa | Desconectarlo en `/mcp` |
| Un fichero de instrucciones de más de 2–3k tokens | Pasar procedimientos a skills y dejar solo reglas; `aitk-context-setup` lo audita |
| Muchas skills o plugins que no usa | Desactivar los plugins sobrantes; `aitk doctor` lista las skills que se solapan |
| Menos del 50 % y una sola tarea | Nada: dilo y termina |

- Da el ahorro aproximado solo si sale de la medición.
- El system prompt y las herramientas integradas no se pueden recortar: no los propongas.
- Distingue lo que ayuda ahora (conversación) de lo que ayudará en las próximas sesiones (lo fijo).

### 4. Responde

En el idioma del usuario, sin tablas y en menos de 150 palabras:

1. **Veredicto** en una frase: bien, conviene actuar pronto o conviene actuar ya.
2. **Qué lo llena**, con una o dos cifras y su causa concreta en esta sesión.
3. **Qué haría yo**, con el comando o la frase lista para copiar.

Ejemplo:

> Vas bien de momento, pero conviene limpiar pronto: llevas el 62 %. Casi la mitad son ficheros que leí para el fallo
> del login, que ya está resuelto.
>
> Como ahora pasamos a los tests del carrito, haría esto:
> `/compact Conserva la decisión sobre el token de sesión y los tests pendientes del carrito`
>
> Para otras sesiones: tu `CLAUDE.md` ocupa 6k. Lo del despliegue estaría mejor en una skill.

## Criterios de validación

- Las cifras salen de la medición y se presentan como aproximadas.
- Cada recomendación se apoya en algo de esta sesión, no en consejos genéricos.
- No se ha compactado, borrado, desconectado ni editado nada: solo se propone. Se aplica si el usuario lo pide.

## Herramientas y alternativas

- Claude Code con el plugin `aitk-context`: medición automática. `/aitk-context-panel` abre el mismo dato en un panel.
- Claude Code sin el plugin: `/context`.
- Codex y OpenCode: sin medición automática; usa el dato de contexto que muestre la herramienta si el usuario lo da.

## Limitaciones

- La medición es una estimación local, anterior a cargar esta skill: puede variar respecto al consumo facturado.
- El diagnóstico es una respuesta del modelo y consume tokens; el panel no.
