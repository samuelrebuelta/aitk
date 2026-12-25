---
name: aitk-code-review
description: "Al revisar una PR, una rama, cambios locales o un commit, o antes de abrir una PR. Es la revisión de código canónica del toolkit, guiada por el diff: impacto directo e indirecto, riesgo, bugs, regresiones y deuda, qué otras dimensiones aplican e informe final con veredicto."
---

# Revisión de código guiada por el diff

## Propósito

Revisar un cambio concreto con evidencia, encontrar defectos reales (bugs, regresiones, incumplimientos de convenciones, huecos de tests) y emitir un veredicto reproducible con el formato común del toolkit. Es la skill orquestadora: decide qué otras dimensiones (tests funcionales, navegador, UX, accesibilidad, SEO, seguridad, rendimiento, arquitectura) aplican al cambio.

## Cuándo usarla

- Revisar una PR, una rama frente a su base, cambios staged/unstaged o un commit.
- Autorrevisión del agente principal antes de dar por terminada una implementación.
- En una sesión nueva, como revisión independiente que recibe solo un alcance y los requisitos y devuelve un informe.

## Cuándo no usarla

- Para auditorías profundas de una sola dimensión: `aitk-performance`, `aitk-architecture`, `aitk-ui-review`.
- Para revisar un repositorio entero sin un cambio de referencia (no hay diff que acote).

## Metodología

1. **Fijar base y head** (ejemplos, adapta al proyecto):
   - PR: `gh pr view <n> --json baseRefName,headRefName,headRefOid,files` y `gh pr diff <n>`.
   - Rama: `git merge-base origin/<base> HEAD` y `git diff <merge-base>...HEAD --stat`.
   - Local: `git diff --staged` y `git diff`; commit: `git show <sha>`.
   - Anota los SHA exactos: el informe se refiere a ellos.
2. **Leer reglas del proyecto** relevantes para los ficheros tocados (no todo el repo).
3. **Entender la intención**: título/descripción de la PR, issue o criterios de aceptación. Si no existen, dilo como limitación.
4. **Análisis de impacto**: traza efectos directos e indirectos (llamadores, contratos, estado global, reglas de negocio). Nunca decidas el alcance por la extensión del fichero: un cambio en un servicio puede romper la UI sin tocar HTML/CSS. Ver [references/risk-and-impact.md](references/risk-and-impact.md).
5. **Clasificar el riesgo** (bajo/medio/alto) y decidir qué dimensiones aplican; marca el resto como SKIPPED con motivo.
6. **Revisar el código** con [references/review-checklist.md](references/review-checklist.md): lee el diff con contexto suficiente (`git diff -U20` o el fichero completo solo donde haga falta).
7. **Verificar cada hallazgo** antes de reportarlo: releer el código real, buscar el caso que lo dispara o reproducirlo con un test temporal aislado. Si no puedes confirmarlo, descártalo o márcalo como duda explícita.
8. **Clasificar** cada hallazgo como introducido por el cambio o preexistente (`git blame`, comparar con la base).
9. **Delegar o ejecutar** las dimensiones aplicables (otras skills del toolkit) y recoger su estado.
10. **Emitir el informe** con [references/report-template.md](references/report-template.md).

Reglas de comportamiento:

- Respeta los patrones existentes aunque no sean tu preferencia; sin nitpicks de estilo que el linter no exija.
- No propongas refactors ajenos al cambio; menciona deuda preexistente solo si el cambio la agrava.
- En modo revisión: no modifiques código de producción ni apliques correcciones automáticas.

## Criterios de validación

- Base y head identificados por SHA y alcance completo listado (ficheros y efectos indirectos).
- Cada hallazgo tiene archivo:línea, evidencia verificable y solución concreta.
- Cada dimensión tiene estado PASS / FAIL / SKIPPED / BLOCKED con justificación.
- APPROVE solo si todas las dimensiones relevantes tienen evidencia suficiente; si falta alguna, INCONCLUSIVE.
- Evidencias: comandos ejecutados con su resultado resumido (código de salida, líneas relevantes); por hallazgo, fragmento de código o salida que lo demuestra y pasos para reproducirlo.

## Herramientas y alternativas

- Git (`diff`, `merge-base`, `log`, `blame`) siempre; `gh` si hay PR en GitHub (si no, el diff local).
- Búsqueda de usos: `rg`/`grep`; grafo de dependencias del proyecto si existe (por ejemplo `nx graph`, `nx show projects --affected`).
- Linters, typecheck y tests del proyecto como evidencia objetiva (scripts de package.json, Makefile, etc.).

## Limitaciones

- Sin requisitos explícitos solo se puede validar la coherencia interna, no la corrección funcional.
- El análisis estático no garantiza ausencia de bugs: dilo cuando no hubo ejecución.
- Si falta acceso (PR privada, CI, credenciales), marca BLOCKED y continúa con lo demás.

## Referencias

- [references/report-template.md](references/report-template.md): cárgala siempre al redactar el informe final; define el vocabulario común (estados, gravedades, campos de hallazgo, veredicto).
- [references/risk-and-impact.md](references/risk-and-impact.md): cárgala en los pasos 4-5, para trazar impacto y clasificar el riesgo.
- [references/review-checklist.md](references/review-checklist.md): cárgala en el paso 6, al revisar el código línea a línea.
