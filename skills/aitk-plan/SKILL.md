---
name: aitk-plan
description: "Antes de un cambio grande, que toca varios ficheros o áreas, o cuyo alcance es ambiguo, o cuando piden «planifica» o una spec corta. Descubre las convenciones del repo, separa requisitos de supuestos y produce un plan de pasos pequeños y verificables con ficheros afectados, riesgos y lo que queda fuera."
---

# Plan o spec corta

## Propósito

Convertir una petición grande o ambigua en un plan que se pueda ejecutar y comprobar paso a paso, sin descubrir a mitad de camino que faltaba una decisión, un requisito o un fichero. El plan vive en la conversación salvo que el usuario pida un documento.

## Cuándo usarla

- El cambio toca varios ficheros, módulos o capas, o es difícil de revertir.
- La petición es ambigua: falta alcance, criterio de aceptación o decisión.
- El usuario pide un plan, una spec corta o «piénsalo antes de tocar nada».
- Una tarea larga que puede cambiar de agente a mitad (el plan da el «Siguiente paso» de `aitk-brain`).

## Cuándo no usarla

- Cambios pequeños y claros que siguen un patrón existente: hazlos.
- Decisiones de arquitectura con alternativas y trade-offs, contratos entre sistemas o migraciones: `aitk-architecture` (puede usar este plan como salida final).
- Diagnóstico de un fallo: `aitk-debug`.

## Metodología

1. **Descubre las convenciones**: AGENTS.md, CLAUDE.md, README, `docs/` y 1-2 cambios análogos ya hechos (`git log --oneline -- <ruta>`). Si el proyecto tiene `docs/specs/`, `docs/plans/` o una herramienta de specs adoptada, sigue su formato y ubicación.
2. **Entiende la petición**: reformúlala en una frase y separa:
   - **Requisitos**: lo que el usuario ha pedido o se deduce sin duda.
   - **Supuestos**: lo que das por hecho para avanzar; márcalos para que el usuario los confirme.
   - **Preguntas abiertas**: solo las que bloquean; pregúntalas antes de seguir.
3. **Localiza el impacto**: ficheros, módulos, contratos, datos y consumidores afectados (`rg`, grafo de dependencias si existe). Lectura selectiva, no exhaustiva.
4. **Divide en pasos pequeños y verificables**, en orden de ejecución. Cada paso indica:
   - qué cambia y en qué ficheros;
   - cómo se comprueba (test, comando, typecheck, comportamiento observable);
   - si deja el repositorio en estado consistente (idealmente, sí: cada paso es un commit posible).
   Ordena para reducir riesgo: primero lo que desbloquea o valida supuestos (prototipo, test que fija el comportamiento actual), después el cambio, al final la limpieza.
5. **Riesgos**: qué puede salir mal (compatibilidad, datos, rendimiento, seguridad, despliegue), cómo se detectaría y cómo se mitiga o revierte.
6. **Fuera de alcance**: lo que no se hará y por qué, incluidos refactors tentadores y mejoras relacionadas.
7. **Entrega** el plan en la conversación, con este esqueleto: objetivo, requisitos, supuestos, preguntas, pasos, riesgos, fuera de alcance. Crea un fichero (en `docs/specs/`, `docs/plans/` o la ubicación del proyecto) solo si el usuario lo pide.
8. **Espera confirmación** de los supuestos y preguntas antes de implementar si cambian el plan; si no, sigue y avisa.

Forma del plan:

- Proporcional al cambio: unas líneas para un cambio mediano, una página como mucho para uno grande.
- Sin código salvo firmas o contratos imprescindibles para entender un paso.
- Los pasos se numeran para poder referirse a ellos («hecho el 3, sigo con el 4»).

## Criterios de validación

- Cada requisito está cubierto por al menos un paso; cada supuesto está marcado como tal.
- Cada paso nombra ficheros concretos y una comprobación ejecutable u observable.
- Los riesgos tienen mitigación o plan de reversión; lo que queda fuera está explícito.
- El plan sigue las convenciones y el formato de specs o planes del proyecto si existen.
- Evidencias: rutas de las convenciones y ejemplos análogos consultados que sustentan el plan.

## Limitaciones

- El plan se basa en lo leído: el conocimiento tácito del equipo o requisitos no escritos pueden cambiarlo.
- Las estimaciones de esfuerzo son orientativas; indica su incertidumbre.
- Un plan no sustituye a la verificación: cada paso se comprueba al ejecutarlo.
- Si al ejecutarlo aparece algo que invalida un paso o un supuesto, se actualiza el plan y se avisa; no se sigue con el plan viejo.
