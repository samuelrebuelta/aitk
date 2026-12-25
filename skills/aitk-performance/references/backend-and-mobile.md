# Rendimiento de backend, base de datos, builds y móvil

Cada sospecha por lectura de código es hipótesis hasta medirla. No lances carga contra entornos compartidos o
producción sin autorización explícita. Los comandos son ejemplos: adapta al proyecto.

## Latencia de backend

1. Mide p50/p95/p99 del endpoint en local con datos representativos (p. ej. `autocannon`, `k6`, `hey`).
2. Descompón el tiempo: trazas/APM si existen; si no, logs con tiempos por fase (auth, BD, terceros, serialización).
3. Revisa:
   - [ ] Llamadas a terceros en serie que podrían ir en paralelo; timeouts y reintentos acotados.
   - [ ] Serialización de respuestas grandes; paginación y selección de campos.
   - [ ] Trabajo síncrono que podría ir a segundo plano (emails, thumbnails, informes).
   - [ ] Cold starts en serverless (tamaño del paquete, inicialización global, instancias mínimas).
   - [ ] Pools de conexiones dimensionados; conexiones creadas por petición.

## Base de datos

- [ ] **N+1**: consultas dentro de bucles o resolvers por elemento. Confirma contando consultas por petición
      (log de queries, contador en test).
- [ ] **Índices**: filtros y ordenaciones frecuentes cubiertos. Confirma con el plan de ejecución:

```sql
EXPLAIN ANALYZE SELECT ... ;   -- PostgreSQL; busca Seq Scan en tablas grandes y filas estimadas vs reales
```

- [ ] Consultas sin límite o que traen columnas/documentos completos innecesarios.
- [ ] En BD documentales (p. ej. Firestore, MongoDB): índices compuestos necesarios, lecturas por documento en bucle,
      listeners en tiempo real sobre colecciones grandes, coste por lectura.
- [ ] Transacciones largas o bloqueos; contención en filas calientes.
- [ ] Caché (memoria, Redis, CDN) con clave, TTL e invalidación definidos; sin cachear datos por usuario en caché compartida.

Sin datos de volumen real, el análisis de índices es indicativo: indícalo.

## Trabajo en segundo plano

- [ ] Colas y jobs idempotentes, con concurrencia y reintentos acotados (backoff).
- [ ] Jobs programados no se solapan ni procesan todo el dataset en cada ejecución.
- [ ] Procesamiento por lotes con tamaño acotado de memoria (streaming en vez de cargar todo).
- [ ] Métricas de duración y backlog disponibles.

## Tiempos de build y CI

1. Mide: `time npm run build` (o equivalente) en frío y con caché, varias veces.
2. Identifica la fase lenta: verbose/profile del build tool (p. ej. `nx run <proyecto>:build --verbose`,
   `nx graph`, `--profile` de webpack, `tsc --extendedDiagnostics`, `xcodebuild -showBuildTimingSummary`).
3. Revisa:
   - [ ] Caché local/remota del build tool activa y con hits (p. ej. Nx cache, Turborepo, Gradle build cache).
   - [ ] Solo se construyen/testean proyectos afectados (`affected`) en CI.
   - [ ] Type-check y lint no duplicados en varios pasos.
   - [ ] Dependencias de CI cacheadas por hash de lockfile.
   - [ ] Paralelismo de tareas configurado según CPUs del runner.

## Móvil: rendimiento y energía

Mide en dispositivo o simulador de release (no debug). El simulador no es fiable para energía ni GPU.

- **Arranque**: tiempo hasta primer frame/interactividad; trabajo síncrono en `AppDelegate`/`Application.onCreate`/
  inicialización del WebView.
- **Fluidez**: frames perdidos en scroll; trabajo en hilo principal (decodificación de imágenes, parsing JSON,
  acceso a disco); en SwiftUI, vistas que se recomputan por estado demasiado amplio (ejemplo).
- **Memoria**: picos y fugas (ciclos de retención con closures, delegates fuertes, imágenes a resolución completa).
- **Energía**: polling en lugar de push, localización con precisión excesiva, timers en background, red frecuente
  sin agrupar, animaciones continuas.
- **Híbridas** (p. ej. Capacitor/Ionic): coste del WebView, tamaño del bundle web, puente nativo invocado en bucle.

Herramientas de ejemplo:

- iOS: Instruments (Time Profiler, Allocations, Leaks, Energy Log, Hangs), Xcode Organizer (métricas de campo),
  MetricKit, `xcrun xctrace record --template 'Time Profiler' --launch <app>`.
- Android: Android Studio Profiler, Macrobenchmark, Perfetto, `adb shell dumpsys gfxinfo <paquete>`.
- Si no hay dispositivo/simulador disponible: `BLOCKED` con motivo.

Limpieza: apaga y elimina los simuladores o emuladores creados para medir y borra las carpetas de build temporales.

## Plantilla de propuesta

| Cuello de botella (evidencia) | Fix propuesto | Impacto estimado (método) | Coste/riesgo | Verificación |
| --- | --- | --- | --- | --- |
| 51 consultas por petición en `/orders` (log de queries) | Cargar items con join/`IN` | -180 ms p95 (modelo 50 × 4 ms) | Bajo | Contador de queries en test + autocannon |
