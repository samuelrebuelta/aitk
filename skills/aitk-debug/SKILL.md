---
name: aitk-debug
description: "Cuando algo falla, lanza un error, da un resultado incorrecto o dejó de funcionar tras un cambio (bug o regresión). Reproduce el fallo de forma determinista antes de tocar código, acota la causa con hipótesis de una en una y evidencia, corrige la causa y no el síntoma y deja un test de regresión."
---

# Diagnóstico de bugs y regresiones

## Propósito

Encontrar la causa real de un fallo con evidencia y corregirla de forma que no vuelva: primero se reproduce, después se acota, luego se corrige y por último se demuestra con un test que fallaba antes y pasa después.

## Cuándo usarla

- Un error, excepción, cuelgue o resultado incorrecto reportado por el usuario, un test o la CI.
- Una regresión: algo que funcionaba en una versión anterior y ya no.
- Un test intermitente (flaky) cuya causa hay que entender, no silenciar.
- Un comportamiento inexplicable durante una implementación que bloquea el avance.

## Cuándo no usarla

- Lentitud o consumo de recursos sin fallo funcional: `aitk-performance`.
- Vulnerabilidades o fallos de permisos: revísalos como seguridad, no como bug aislado.
- Cambios de comportamiento deseados (es una funcionalidad nueva, no un bug).
- Fallos de entorno ya identificados (credenciales, red, dependencias sin instalar): se arreglan o se reportan como BLOCKED.

## Metodología

1. **Fija el síntoma**: qué se esperaba, qué ocurre, dónde (entorno, versión o SHA, datos, usuario) y desde cuándo. Copia el error exacto y la traza; no los parafrasees.
2. **Reproduce de forma determinista antes de tocar nada**: un comando, test o secuencia de pasos que falle siempre. Si es intermitente, fija semilla, reloj, orden de tests, concurrencia o red hasta que falle de forma fiable o mide su frecuencia (n de m ejecuciones). Sin reproducción, no hay corrección: dilo y recoge más datos.
3. **Reduce a un caso mínimo**: quita datos, pasos y dependencias mientras siga fallando. Cuanto menor el caso, más obvia la causa.
4. **Acota**:
   - Regresión con versión buena conocida: `git bisect start <malo> <bueno>` y `git bisect run <comando que falla>`; si no, compara el diff entre ambas.
   - Sin versión buena: sigue el dato desde la entrada hasta el fallo con logs temporales, depurador o asserts en los puntos frontera.
   - Lee los logs y trazas existentes antes de añadir instrumentación nueva.
   - Divide el espacio de búsqueda: desactiva la mitad del código, datos o configuración implicados y comprueba en qué mitad sigue el fallo.
   - Compara entornos cuando falle en uno y no en otro: versiones, variables, datos, zona horaria, locale, permisos.
5. **Hipótesis de una en una**: formula una causa concreta, predice qué observarías si fuera cierta, haz el experimento mínimo que la confirme o descarte y anota el resultado. No cambies varias cosas a la vez.
6. **Corrige la causa, no el síntoma**: evita `try/catch` que silencian, reintentos, `null` checks o esperas que esconden el fallo sin explicarlo. Si la causa está fuera de tu alcance (dependencia, servicio externo), aplica un remedio explícito y documenta la causa real.
7. **Test de regresión**: escribe primero el test que reproduce el fallo, compruébalo en rojo, aplica la corrección y compruébalo en verde. Sigue las convenciones de tests del proyecto.
8. **Busca hermanos**: el mismo patrón defectuoso en otros llamadores o ficheros (`rg`). Corrígelos o repórtalos.
9. **Limpia**: elimina logs temporales, `debugger`, flags, datos de prueba y ramas o worktrees de bisect (`git bisect reset`).
10. **Verifica alrededor**: ejecuta los tests relacionados con la zona tocada y, si el fallo era visible, el flujo en la app (`aitk-browser-testing`).

Reglas:

- No uses datos reales ni reproduzcas el fallo contra producción sin autorización explícita.
- Si tras tres hipótesis descartadas no hay avance, para, resume lo aprendido y pide más datos al usuario en vez de probar cambios a ciegas.

## Criterios de validación

- El fallo se reproduce de forma determinista antes de la corrección y deja de reproducirse después, con el mismo comando.
- Hay un test de regresión que falla sin la corrección y pasa con ella; si no es automatizable, el motivo y la verificación manual quedan documentados.
- La causa raíz está explicada en una o dos frases y respaldada por la evidencia de un experimento, no por intuición.
- No queda instrumentación temporal en el diff y los tests relacionados pasan.
- Evidencias: comando de reproducción, salida antes y después (extracto, no log completo), hipótesis descartadas con su experimento y commit culpable si hubo bisect.

## Limitaciones

- Fallos que dependen de producción (datos, carga, hardware) pueden no reproducirse en local: acota con logs y trazas existentes y declara la reproducción como parcial.
- Un test intermitente que deja de fallar tras un cambio no prueba la corrección: mide la frecuencia con suficientes ejecuciones.
- Sin acceso al entorno o a los datos que disparan el fallo, la causa es hipótesis: márcalo así.
- `git bisect` exige que cada revisión intermedia compile y que el comando de prueba distinga bien bueno de malo; si no, usa `git bisect skip` o acota a mano.
