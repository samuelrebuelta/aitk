---
name: aitk-performance
description: "Ante una regresión o queja de lentitud, un diff que toca una ruta crítica (listas, consultas, caché, SSR, carga inicial) o una auditoría de rendimiento. Mide primero: métrica y escenario, baseline, ejecuciones repetidas, cuello de botella, propuesta con impacto estimado y plan de verificación."
---

# Análisis de rendimiento

## Propósito

Encontrar y justificar mejoras o regresiones de rendimiento con mediciones reproducibles, no con intuiciones.
Separa lo **demostrado** (medido) de lo **hipotético** (sospechado por lectura de código) y evita la optimización prematura.

## Cuándo usarla

- Hay una regresión o queja concreta (lento, se cuelga, consume batería, el bundle creció, la build tarda).
- El diff toca una ruta crítica: render de listas, bucles sobre datos grandes, consultas, caché, SSR, carga inicial.
- Se pide una auditoría de rendimiento o validar un objetivo (presupuesto de bundle, LCP, p95 de latencia).

## Cuándo no usarla

- Cambios sin impacto plausible en rendimiento: no inventes optimizaciones.
- Microoptimizaciones sin métrica objetivo ni problema observado.
- Pruebas de carga contra producción o sistemas compartidos sin autorización explícita.

## Metodología

Reutiliza y respeta los presupuestos, budgets y benchmarks que ya tenga el proyecto.

1. **Define la pregunta.** Métrica (LCP, INP, p95 ms, MB de bundle, FPS, memoria, segundos de build, mAh), escenario
   (ruta, dataset, dispositivo, red, caché fría/caliente) y umbral de éxito. Sin métrica, no hay conclusión.
2. **Detecta el stack y lo que ya existe.** Scripts de benchmark, budgets (p. ej. `budgets` en `angular.json`,
   `size-limit`, `bundlesize`), Lighthouse CI, perfiles guardados. Reutilízalos antes de crear nada.
3. **Acota desde el diff.** `git diff --stat <base>...HEAD`; lee solo ficheros en la ruta caliente.
4. **Baseline.** Mide en la revisión base (p. ej. `git worktree add <tmp> <base>`) en las mismas condiciones.
5. **Mide el cambio.** Mismo entorno, varias ejecuciones (mínimo 3; 5-10 si hay ruido), descarta warm-up,
   reporta mediana y dispersión (min-max o desviación). Ver [references/measurement-protocol.md](references/measurement-protocol.md).
6. **Localiza el cuello de botella** con profiler o trazas, no por lectura: CPU, red, render, memoria, I/O, BD.
   Usa las guías por área: [references/web-performance.md](references/web-performance.md) y
   [references/backend-and-mobile.md](references/backend-and-mobile.md).
7. **Propón el fix** con impacto estimado (y cómo se estimó), coste (complejidad, riesgo, mantenimiento) y alternativas.
   Prefiere el cambio más pequeño que resuelve el cuello de botella medido.
8. **Plan de verificación.** Qué medir tras el fix, con qué comando, umbral esperado y cómo evitar regresiones
   (budget, test de rendimiento, alerta).
9. **Escala si procede.** Si la investigación es amplia (varios sistemas, profiling largo, carga), propón al usuario
   seguirla en una sesión dedicada con esta misma skill, con el alcance y el entorno de medición acordados.

En modo revisión/auditoría: no modifiques código de producción ni apliques optimizaciones automáticamente.
Para arrancar la app y usar el navegador, usa aitk-browser-testing.

## Criterios de validación

- Una regresión o mejora solo se afirma si la diferencia de medianas supera el ruido observado entre ejecuciones.
- Las comparaciones usan el mismo hardware, build (producción, no dev), datos y condiciones de red/caché.
- Los hallazgos por lectura de código (p. ej. N+1 aparente, re-render sospechoso) se reportan como hipótesis
  con el experimento que los confirmaría.
- Gravedad orientativa: degrada un objetivo acordado o la experiencia en ruta crítica = high/critical;
  degradación medible fuera de ruta crítica = medium; mejora oportunista = low.
- Usa el vocabulario compartido (PASS/FAIL/SKIPPED/BLOCKED, critical/high/medium/low) de aitk-code-review.
- Evidencias: pregunta, métrica, escenario y entorno (hardware, build, red, dataset); tabla baseline frente a cambio con n ejecuciones, mediana, dispersión y delta absoluto y relativo; extracto del perfil o traza que señala el cuello de botella, no el log completo; por propuesta, impacto estimado, coste, riesgo y verificación.

## Herramientas y alternativas

- Web: Lighthouse CLI, DevTools Performance/Memory, `web-vitals`, WebPageTest si hay acceso.
- Bundle: stats del bundler (p. ej. `--stats-json`, `vite build --mode production` + `rollup-plugin-visualizer`),
  `source-map-explorer`, `size-limit`.
- Backend: `EXPLAIN ANALYZE`, logs de consultas, APM/trazas si existen, `autocannon`/`k6`/`hey` en local.
- Builds: `time`, perfiles del build tool (p. ej. `nx run <t> --verbose`, `--profile`), caché de CI.
- Móvil: Instruments (Time Profiler, Allocations, Leaks, Energy Log), métricas de Xcode/MetricKit, Android Studio Profiler.
- Si no puedes ejecutar una medición necesaria: `BLOCKED` con motivo; no estimes números como si fueran medidos.

## Limitaciones

- Laboratorio no es campo: sin RUM/CrUX no se pueden afirmar mejoras para usuarios reales.
- El entorno local (CPU, red, caché) introduce ruido; mediciones en máquinas compartidas o CI pueden ser inestables.
- Las mejoras en un microbenchmark no implican mejora percibida en la app.
- Sin datos representativos (volumen de producción) el análisis de BD es indicativo.

## Referencias

- [references/measurement-protocol.md](references/measurement-protocol.md): siempre que vayas a medir o comparar (pasos 4-5 y 8).
- [references/web-performance.md](references/web-performance.md): frontend, render, memoria en cliente, red, bundle, SSR y Core Web Vitals.
- [references/backend-and-mobile.md](references/backend-and-mobile.md): latencia de backend, BD, trabajos en segundo plano,
  tiempos de build y rendimiento/energía en móvil.
