# Protocolo de medición

Objetivo: que cualquier afirmación de rendimiento sea reproducible y distinga señal de ruido.
Los comandos son ejemplos: adapta al proyecto.

## 1. Definir la pregunta

Rellena antes de medir:

| Campo | Ejemplo |
| --- | --- |
| Métrica | LCP (ms), p95 de `/api/orders` (ms), tamaño `main.js` gzip (KB), tiempo de `build` (s) |
| Escenario | Ruta `/products`, 500 items, caché fría, móvil emulado, red 4G lenta |
| Entorno | Máquina, SO, versión de runtime, build de producción |
| Umbral | LCP <= 2.500 ms; delta de bundle <= +5 KB; p95 <= 300 ms |
| Hipótesis | "El nuevo componente re-renderiza la lista completa en cada tecla" |

## 2. Preparar baseline y candidato

```bash
git worktree add <ruta-temporal>/perf-base <base-sha>   # baseline aislado (adapta la ruta)
# build de producción en ambos, mismas flags y variables de entorno
```

- Mismo dataset (fixtures o seed), misma versión de dependencias, mismo hardware.
- Cierra procesos pesados; en portátiles, con cargador y sin modo ahorro.
- Elimina el worktree al terminar (`git worktree remove <ruta-temporal>/perf-base`).

## 3. Ejecutar

- Calentamiento: 1-2 ejecuciones descartadas (JIT, cachés de disco, compilación).
- Repeticiones: mínimo 3; 5-10 si la dispersión supera ~5 %. Alterna base y candidato (A B A B) para repartir ruido.
- Una variable cada vez: no mezcles el fix con otros cambios.

Ejemplos:

```bash
# Web (lab)
for i in 1 2 3 4 5; do npx lighthouse <url> --only-categories=performance --output=json \
  --output-path=./lh-$i.json --quiet --chrome-flags="--headless"; done
jq '.audits["largest-contentful-paint"].numericValue' lh-*.json

# CLI / build
hyperfine --warmup 1 --runs 5 'npm run build'          # si hyperfine está disponible
# HTTP local
npx autocannon -d 20 -c 10 http://localhost:3000/api/orders
```

## 4. Analizar

- Reporta **mediana** (robusta a outliers) y dispersión (min-max, desviación estándar o IQR).
- Para latencias, reporta percentiles (p50, p95, p99), no solo la media.
- Regla práctica: hay diferencia si las medianas difieren más que la dispersión de cada grupo y el sentido se repite.
- Si el resultado es ambiguo, aumenta repeticiones o reduce ruido antes de concluir; no fuerces una conclusión.

Plantilla de resultado:

| Métrica | n | Base (mediana, rango) | Cambio (mediana, rango) | Delta | Conclusión |
| --- | --- | --- | --- | --- | --- |
| LCP ms | 5 | 2.310 (2.250-2.400) | 2.780 (2.700-2.850) | +470 (+20 %) | Regresión demostrada |

## 5. Lab vs campo

- **Lab** (Lighthouse, benchmark local): controlado, sirve para comparar revisiones. No representa usuarios reales.
- **Campo** (RUM, CrUX, Search Console, APM, MetricKit): usuarios reales, p75. Úsalo solo si está disponible y dilo.
- INP solo se mide bien en campo; en lab usa TBT o interacciones scriptadas como proxy y decláralo.

## 6. Estimar impacto de un fix

- Basado en medición: "el perfil muestra 180 ms en `sortItems`; eliminarlo reduce hasta ~180 ms".
- Basado en modelo: "N+1 con 50 items → 51 consultas × ~4 ms = ~200 ms; con join, 1 consulta".
- Indica siempre el método y la incertidumbre; marca como hipótesis lo no medido.

## 7. Verificación y prevención

- Repite el protocolo tras el fix y compara con la misma baseline.
- Propón un guardián: budget en el bundler, `size-limit` en CI, Lighthouse CI con aserciones, test de rendimiento
  con umbral holgado, alerta en APM. Respeta el sistema que ya tenga el proyecto.

## Antipatrones

- Medir en modo desarrollo, con source maps o devtools abiertas afectando al resultado.
- Una sola ejecución; comparar máquinas distintas; comparar caché fría con caliente.
- Optimizar sin perfil ("seguro que es esto").
- Presentar estimaciones como mediciones.
