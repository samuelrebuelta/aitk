# Skills

## Catálogo

| Skill | Cubre | Ejemplo de petición | Referencias |
|---|---|---|---|
| `aitk-code-review` | Revisión guiada por diff, impacto, riesgo, hallazgos y **plantilla de informe común** | «Revisa esta PR» / «Revisa los cambios de mi rama» | report-template, risk-and-impact, review-checklist |
| `aitk-browser-testing` | Arranque de la app, verificación de versión, navegador, consola/red, capturas, simuladores | «Prueba este flujo en navegador / simulador» | tool-discovery, playwright-recipes, native-simulators |
| `aitk-ui-review` | UX y visual frente al sistema de diseño, accesibilidad WCAG 2.2 AA (y nativa) y SEO técnico, en una sola sesión de navegador | «Revisa la UX y la accesibilidad de esta pantalla» / «Comprueba el impacto SEO de estas rutas» | ux-checklist, visual-comparison, wcag-22-aa-checklist, manual-testing, native-accessibility, seo-checklist, ssr-rendering-checks |
| `aitk-performance` | Protocolo de medición y análisis de rendimiento | «Investiga por qué va lenta esta pantalla / query» | measurement-protocol, web-performance, backend-and-mobile |
| `aitk-architecture` | Análisis de arquitectura, opciones, migraciones y planes | «Diseña la arquitectura de esta funcionalidad» | decision-record-template, migration-patterns, plan-template |
| `aitk-debug` | Diagnóstico de bugs y regresiones: reproducir, acotar, una hipótesis cada vez, corregir la causa y test de regresión | «Este test falla a veces, encuentra por qué» | — |
| `aitk-plan` | Plan corto por pasos verificables antes de un cambio grande o ambiguo | «Hazme un plan antes de tocar nada» | — |
| `aitk-pr` | Juntar commits `wip:`, comprobar y redactar la descripción de la PR (sin publicar) | «Prepara la PR» | — |
| `aitk-context-setup` | Arquitectura de contexto IA de un repositorio (AGENTS.md común, CLAUDE.md mínimo, mapa, canónico, specs, skills de proyecto, hooks) y auditoría de madurez | «Monta el setup IA de este repo» / «Audita el contexto IA» | layout, entrypoints, knowledge-and-specs, skills-hooks-tools, audit-checklist |
| `aitk-context-check` | Diagnóstico en lenguaje natural del contexto de la sesión actual: qué lo llena y si conviene seguir, compactar o abrir otra. Los datos los pone el plugin `aitk-context` (solo Claude Code) | «¿Cómo voy de contexto?» | — |
| `aitk-brain` | AI Brain en Notion: montar la base «Relevos» y retomar, actualizar, ceder y cerrar tareas, o el proyecto que las agrupa, entre sesiones y agentes, contrastando con git | «Monta el cerebro» / «Deja el relevo» / «Retoma» / «¿Qué tengo pendiente?» | esquema |
| `aitk-delegate-task` | Asignar una fase de una tarea a otro agente CLI (opencode hoy, extensible a Codex): encargo con worktree, modo `read`/`write`, modelo y prompt; espera, recogida, comprobación de git y validación de cada hallazgo | «Que opencode revise mi rama antes de la PR» | adapters |

El vocabulario común (PASS/FAIL/SKIPPED/BLOCKED, gravedades, campos de hallazgo y veredicto) se define una sola vez en `aitk-code-review/references/report-template.md`.

## Formato

Estándar `SKILL.md` compatible con las tres plataformas:

```markdown
---
name: aitk-xxx        # igual a la carpeta, prefijo aitk-, ^[a-z0-9]+(-[a-z0-9]+)*$, ≤ 64
description: "…"         # qué hace y cuándo usarla (≤ 1024; recomendado ≤ 500)
---
```

Solo se admiten claves portables (`name`, `description`, `license`, `compatibility`, `metadata`). Campos propios de una plataforma (`allowed-tools`, `context: fork`…) se rechazan en `validate` porque cambiarían el comportamiento solo en una herramienta.

Secciones: Propósito · Cuándo usarla · Cuándo no usarla · Metodología · Criterios de validación (incluye las evidencias) · Herramientas y alternativas · Limitaciones · Referencias. La `description` empieza por el disparador (qué pide el usuario o qué toca el cambio) y después dice qué hace.

## Progressive disclosure

- Solo `name` y `description` están siempre en contexto.
- El SKILL.md se carga al invocar la skill; las `references/` solo cuando el SKILL.md lo indica para ese paso.

## Prioridad frente a las skills del proyecto

Ni Claude Code, ni Codex ni OpenCode aplican de forma nativa «el proyecto antes que lo global» (Claude Code, de hecho, da prioridad a las skills personales sobre las del proyecto con el mismo nombre). Por eso:

1. Todas las skills globales usan el prefijo `aitk-`: nunca colisionan con las del proyecto.
2. La política de prioridad vive en un solo sitio, las instrucciones globales ([config/partials/context-precedence.md](../config/partials/context-precedence.md)); las skills solo añaden lo específico (por ejemplo, que mandan `SECURITY.md` o los datos de prueba del proyecto). `validate` y los tests comprueban que las instrucciones la incluyen.
3. Las instrucciones globales fijan una skill canónica por tarea cuando hay varias instaladas para lo mismo; `aitk doctor` lista las que se solapan.
4. La CLI nunca escribe dentro de un proyecto.

## Añadir una skill

1. Crea `skills/aitk-<nombre>/SKILL.md` (y `references/` si hace falta).
2. `aitk validate`.
3. Añade en `evals/activation.yaml` al menos una frase que deba activarla y otra parecida que no (un test lo exige).
4. `aitk sync` (crea los enlaces nuevos).

## Evals

`validate` comprueba estructura; las evals miden comportamiento. Llaman a `claude -p` con lo instalado (ejecuta `aitk sync` antes), consumen tu suscripción y por eso no entran en `npm run check` ni en CI.

```bash
aitk eval --dry-run                    # lista los casos sin ejecutar nada
aitk eval --only aitk-debug           # ¿la frase activa la skill esperada, y solo cuando toca?
```

- Activación: [evals/activation.yaml](../evals/activation.yaml), con frases `should` y `shouldNot` por skill.
- Los resultados se guardan en `~/.aitk/evals/` con el coste equivalente. Ejecútalas antes y después de cambiar la descripción de una skill.

Las skills de tecnología (Angular, SwiftUI, Ionic, Firebase…) se pueden añadir más adelante con el mismo prefijo; las genéricas no deben depender de ellas.
