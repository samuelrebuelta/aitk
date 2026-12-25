---
name: aitk-architecture
description: "Antes de un cambio estructural: feature que cruza módulos o sistemas, nuevo servicio o integración, cambio de contratos, migración o petición de comparar alternativas o escribir un ADR. Descubre la arquitectura vigente, compara opciones (incluida la mínima) con trade-offs y produce un plan verificable."
---

# Análisis de arquitectura y planificación técnica

## Propósito

Tomar decisiones técnicas justificadas y convertirlas en un plan ejecutable y verificable, respetando la arquitectura
existente. Favorece la solución más simple que cumple los requisitos y evita la sobreingeniería.
No implementa código salvo que se pida explícitamente.

## Cuándo usarla

- Feature que cruza módulos, capas o sistemas; nuevo módulo, servicio, librería o integración.
- Cambio de contratos (API, eventos, esquemas de datos), migraciones de datos o de tecnología.
- Se pide evaluar alternativas, escribir un ADR, diseñar una migración o un plan de implementación.
- Revisión de un diff que introduce dependencias entre módulos o rompe límites establecidos.

## Cuándo no usarla

- Cambios locales que siguen un patrón ya existente en el proyecto: aplica el patrón y listo.
- Bugs puntuales o refactors pequeños sin impacto en límites ni contratos (usa aitk-code-review).
- Decisiones de producto o de negocio: puedes informar trade-offs técnicos, no decidirlas.

## Metodología

Mandan los ADRs, `docs/architecture` y las reglas de límites del proyecto; si crees que una decisión vigente debe cambiar, proponlo como decisión explícita con su ADR.

1. **Descubre la arquitectura existente** (lectura selectiva, no exhaustiva):
   - Estructura y límites: workspaces, apps/libs, capas, paquetes (p. ej. `nx.json`, `project.json` con `tags` y la regla
     `@nx/enforce-module-boundaries`, `pnpm-workspace.yaml`, `Package.swift`, `settings.gradle`).
   - Decisiones previas: `docs/adr/`, `docs/architecture*`, README de módulos, `git log --oneline -- <ruta>` del área.
   - Patrones vigentes: busca 1-2 ejemplos análogos ya implementados y úsalos como referencia.
   - Grafo de dependencias si existe herramienta (p. ej. `nx graph --file=graph.json`, `madge --circular src`).
2. **Clarifica el problema.** Separa requisitos obligatorios (funcionales y no funcionales medibles) de decisiones
   opcionales o preferencias. Lista supuestos y preguntas abiertas; pregunta solo lo que bloquea.
3. **Restricciones.** Compatibilidad (clientes antiguos, versiones de API, apps móviles ya publicadas), coste de operación,
   equipo y conocimiento, plazos, seguridad y cumplimiento, límites de plataforma.
4. **Genera opciones** (2-4). Incluye siempre la **opción mínima** (el cambio más pequeño que cumple) y, cuando tenga
   sentido, **no cambiar nada** con su coste de no actuar.
5. **Matriz de trade-offs.** Evalúa cada opción en: ajuste a requisitos, complejidad, riesgo, reversibilidad, coste de
   operación, rendimiento/escalabilidad, seguridad, deuda técnica creada o pagada, esfuerzo, encaje con convenciones.
6. **Contratos entre sistemas.** Para APIs, eventos y esquemas: forma, propiedad, versionado, compatibilidad hacia
   atrás/adelante, errores, idempotencia, quién consume y cómo se despliega en orden.
7. **Riesgos y dependencias.** Técnicos, de equipo, de terceros; mitigación y señal temprana de cada uno.
8. **Migración** (si aplica): incremental y reversible; evita migraciones que no aporten valor claro.
   Ver [references/migration-patterns.md](references/migration-patterns.md).
9. **Estrategia de pruebas.** Qué se prueba en cada nivel (unidad, integración, contrato, e2e) y qué riesgo cubre.
10. **Recomienda** una opción justificando por qué supera a la mínima; un cambio significativo exige justificación explícita.
    Si la decisión es relevante a largo plazo, redacta un ADR-lite con [references/decision-record-template.md](references/decision-record-template.md).
11. **Plan de implementación** con [references/plan-template.md](references/plan-template.md): pasos ordenados,
    ficheros/módulos, verificación por paso, puntos de rollback.

En modo revisión: no modifiques código; señala violaciones de límites o contratos con evidencia (fichero, import, regla).

## Criterios de validación

- Cada requisito obligatorio está cubierto por la opción recomendada; los opcionales están marcados como tales.
- La opción mínima fue considerada y, si se descarta, hay un motivo concreto.
- La recomendación respeta los límites y convenciones del proyecto o propone cambiarlos explícitamente (ADR).
- Los contratos tienen estrategia de versionado y compatibilidad; el orden de despliegue no rompe consumidores.
- Cada paso del plan es verificable (comando, test, criterio observable) y el plan es reversible o tiene rollback.
- Hallazgos en revisión con el vocabulario compartido (PASS/FAIL/SKIPPED/BLOCKED, critical/high/medium/low) de aitk-code-review.
- Cada afirmación sobre la arquitectura actual cita rutas, configuraciones o ADRs; proponer seguir un patrón exige un ejemplo análogo existente; la matriz de trade-offs muestra la valoración de cada opción y los supuestos; una violación de límites cita el import concreto y la regla que incumple.

## Herramientas y alternativas

- Exploración: `git ls-files | head`, `git grep -n "from '@<scope>/"` para imports entre módulos, `tree -L 2 -d`.
- Límites y ciclos: lint de límites del proyecto (p. ej. `nx lint`, `eslint-plugin-boundaries`, `dependency-cruiser`, `madge`).
- Contratos: OpenAPI/AsyncAPI/JSON Schema/protobuf existentes; diffs de esquema (p. ej. `oasdiff`, `buf breaking`).
- Diagramas: texto o Mermaid en el propio documento; no generes artefactos innecesarios.
- Si no puedes ejecutar un análisis (p. ej. grafo sin herramienta), indícalo como `BLOCKED` y razona con lo leído.

## Limitaciones

- El análisis se basa en el código y la documentación disponibles; el conocimiento tácito del equipo puede cambiar la decisión.
- Estimaciones de esfuerzo y coste son orientativas; indica su incertidumbre.
- Requisitos no funcionales sin cifras (escala, latencia) obligan a trabajar con supuestos: decláralos.
- Para validar rendimiento o seguridad de una opción, usa aitk-performance o una revisión de seguridad específica.

## Referencias

- [references/decision-record-template.md](references/decision-record-template.md): al documentar una decisión relevante (paso 10).
- [references/migration-patterns.md](references/migration-patterns.md): si hay migración de datos, contratos, módulos o tecnología (paso 8).
- [references/plan-template.md](references/plan-template.md): al redactar el plan de implementación (paso 11).
