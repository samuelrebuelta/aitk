# Plantilla de informe y vocabulario común

Este fichero es la fuente única del vocabulario que usan todas las skills `aitk-*`. Las demás skills lo referencian; no lo redefinen.

## Vocabulario

### Estado de una dimensión

| Estado | Significado |
|---|---|
| PASS | Se verificó con evidencia y no hay hallazgos bloqueantes. |
| FAIL | Hay al menos un hallazgo confirmado de gravedad critical o high, o uno medium que el proyecto considere bloqueante. |
| SKIPPED | No aplica al cambio. Requiere motivo ("el cambio no afecta a la UI: solo scripts de CI"). |
| BLOCKED | Aplica pero no se pudo verificar (la app no arranca, falta herramienta, credenciales o permisos). Requiere motivo y qué haría falta. |

Nunca marques PASS sin evidencia ni conviertas un BLOCKED en SKIPPED para mejorar el veredicto.

### Gravedad de un hallazgo

| Gravedad | Criterio orientativo |
|---|---|
| critical | Pérdida o corrupción de datos, caída, vulnerabilidad explotable, flujo principal inutilizable para todos. |
| high | Funcionalidad rota en un caso habitual, regresión visible, barrera de accesibilidad que impide completar una tarea. |
| medium | Fallo en caso límite realista, degradación notable, incumplimiento claro de convención del proyecto, tests insuficientes para un cambio de riesgo. |
| low | Mejora menor, legibilidad, caso muy improbable. No bloquea. |

### Campos de cada hallazgo

1. **Gravedad**: critical / high / medium / low.
2. **Categoría**: bug, regresión, tests, convenciones, mantenibilidad, UX, accesibilidad, SEO, seguridad, rendimiento, arquitectura…
3. **Archivo:línea** (o pantalla/ruta si es un hallazgo de runtime).
4. **Descripción**: qué falla, en una o dos frases.
5. **Evidencia**: fragmento de código, salida de comando, captura (ruta), mensaje de consola.
6. **Pasos de reproducción**: numerados y mínimos.
7. **Impacto**: a quién afecta y cómo.
8. **Solución recomendada**: concreta y coherente con los patrones del proyecto.
9. **Criterio WCAG** (si aplica): número y nombre, solo si es identificable con fiabilidad.
10. **Origen**: introducido por el cambio / preexistente.

### Resultado general

| Veredicto | Cuándo |
|---|---|
| APPROVE | Todas las dimensiones relevantes en PASS o SKIPPED justificado, con evidencia suficiente; sin hallazgos critical/high introducidos. |
| REQUEST CHANGES | Al menos un hallazgo confirmado introducido por el cambio que bloquea (critical/high, o medium bloqueante para el proyecto). |
| INCONCLUSIVE | Alguna dimensión relevante en BLOCKED o con evidencia insuficiente, y no hay hallazgos que justifiquen REQUEST CHANGES. |

Los hallazgos preexistentes no bloquean salvo que el cambio los agrave o los exponga.

## Plantilla

Sé conciso: tablas y listas, sin repetir el diff ni narrar el proceso.

```markdown
## Resultado general: APPROVE | REQUEST CHANGES | INCONCLUSIVE

<1-3 líneas: motivo principal del veredicto.>

## Alcance

- Base: `<rama>@<sha corto>` · Head: `<rama>@<sha corto>` · Origen: PR #<n> | rama | cambios locales | commit
- Ficheros cambiados: <n> (<lista breve o agrupada>)
- Impacto indirecto identificado: <módulos, pantallas, contratos afectados>
- Riesgo: bajo | medio | alto — <criterio que lo justifica>
- Requisitos usados: <issue, criterios de aceptación> | "No hay requisitos explícitos"

## Dimensiones

| Dimensión | Estado | Justificación |
|---|---|---|
| Código | PASS | ... |
| Tests funcionales | FAIL | ... |
| Navegador / app | BLOCKED | La app no arranca: <error resumido> |
| UX | SKIPPED | El cambio no altera la UI ni los datos mostrados |
| Accesibilidad | ... | ... |
| SEO | ... | ... |
| Seguridad | ... | ... |
| Rendimiento | ... | ... |
| Arquitectura | ... | ... |

## Problemas

<Ordenados por gravedad: critical > high > medium > low. Introducidos antes que preexistentes.>

### [high] <título corto>
- Categoría: ... · Ubicación: `ruta/fichero.ts:42` · Origen: introducido
- Descripción: ...
- Evidencia: ...
- Reproducción: 1. ... 2. ...
- Impacto: ...
- Solución recomendada: ...
- WCAG: <si aplica>

## Evidencias

- Comandos ejecutados y resultado resumido (`<comando>` → exit 0, 42 tests OK).
- Capturas y logs: rutas fuera del repo (p. ej. `<tmp>/review-<sha>/home-mobile.png`).

## Limitaciones

- Qué no se pudo verificar y por qué; qué haría falta para cerrarlo.
```

## Reglas de redacción

- Un hallazgo por problema; agrupa ocurrencias idénticas con todas sus ubicaciones.
- Sin hallazgos especulativos: si no está confirmado, va a Limitaciones como duda.
- Las mejoras opcionales (no defectos) van en una sección final breve "Sugerencias (no bloqueantes)" o se omiten.
- Si varias skills aportan dimensiones, el informe es uno solo: cada skill devuelve su fila de la tabla y sus hallazgos.
