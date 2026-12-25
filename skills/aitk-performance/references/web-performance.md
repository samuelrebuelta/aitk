# Rendimiento web y frontend

Guía por área. Cada sospecha de lectura de código es hipótesis hasta confirmarla con perfil o medición.
Para arrancar la app y usar el navegador, usa aitk-browser-testing.

## Render y re-renders innecesarios

Señales: interacciones lentas (INP alto), tareas largas (>50 ms) en el perfil, mismo componente renderizado muchas veces.

- [ ] Listas grandes con clave estable (`track`/`trackBy`, `key`) y virtualización si son largas.
- [ ] Cálculos costosos fuera del render o memoizados (`computed`, `useMemo`, getters cacheados), no en plantillas.
- [ ] Estrategia de detección de cambios acorde al framework (p. ej. Angular `OnPush`/signals, `React.memo`,
      `shallowRef` en Vue) solo si el perfil muestra coste de render; es un ejemplo, no un requisito.
- [ ] Estado global: selectores granulares (p. ej. NgRx/Redux selectors memoizados) para no notificar a todo el árbol.
- [ ] Sin layout thrashing (leer y escribir layout alternativamente en bucles).

Cómo confirmar: DevTools Performance (grabar la interacción), React Profiler, Angular DevTools profiler.

## Memoria, suscripciones y listeners

Señales: memoria que crece al navegar ida y vuelta, ralentización progresiva.

- [ ] Suscripciones (RxJS, stores, websockets) se cancelan al destruir (p. ej. `takeUntilDestroyed`, `unsubscribe`, cleanup de `useEffect`).
- [ ] `addEventListener`, `setInterval`, observers (`ResizeObserver`, `IntersectionObserver`) se eliminan.
- [ ] Cachés en memoria con límite o expiración.
- [ ] Sin referencias a DOM desmontado en closures globales.

Cómo confirmar: DevTools Memory, heap snapshot antes y después de repetir N veces la navegación; buscar "Detached" nodes.

## Red y waterfalls

- [ ] Peticiones independientes en paralelo, no encadenadas sin necesidad.
- [ ] Sin peticiones duplicadas (mismo endpoint varias veces por render o por varios componentes).
- [ ] Caché HTTP adecuada (`Cache-Control`, ETag) para estáticos con hash y respuestas cacheables.
- [ ] Recursos críticos con `preload`/`preconnect`; fuentes con `font-display` adecuado.
- [ ] Compresión (gzip/brotli) y HTTP/2+ en el servidor.

Cómo confirmar: pestaña Network (waterfall, iniciador), HAR, Lighthouse "Avoid chaining critical requests".

## Bundle y lazy loading

- [ ] Rutas y features no iniciales cargadas de forma diferida (lazy routes, `import()`, `@defer`).
- [ ] Sin dependencias grandes para usos pequeños (librerías de fechas o utilidades completas); tree-shaking efectivo.
- [ ] Sin duplicados de la misma librería en distintas versiones.
- [ ] Polyfills y locales solo los necesarios.
- [ ] Budgets del proyecto respetados.

```bash
# Ejemplos, según bundler
npx source-map-explorer 'dist/**/*.js' --json > bundle.json
npx vite-bundle-visualizer
ng build --stats-json && npx esbuild-visualizer --metadata dist/<app>/stats.json
```

Compara tamaños (raw y gzip/brotli) entre base y cambio; atribuye el delta a módulos concretos.

## SSR: TTFB e hidratación

- [ ] TTFB: el servidor no espera llamadas lentas en serie antes de responder; usa caché o streaming si el stack lo permite.
- [ ] Sin trabajo duplicado: datos obtenidos en servidor se transfieren al cliente (p. ej. TransferState, payload serializado)
      en lugar de volver a pedirlos.
- [ ] Hidratación sin mismatches que fuercen re-render completo.
- [ ] Hidratación parcial/diferida para bloques no críticos si el framework lo ofrece.
- [ ] Caché de páginas o fragmentos en servidor/CDN con invalidación definida.

Cómo confirmar: `curl -o /dev/null -s -w 'ttfb=%{time_starttransfer}\n' <url>` repetido; trazas del servidor; consola.

## Core Web Vitals

| Métrica | Bueno (p75 campo) | Causas típicas | Proxy en lab |
| --- | --- | --- | --- |
| LCP | <= 2,5 s | imagen LCP lazy o sin prioridad, TTFB alto, CSS/JS bloqueante, fuentes | LCP de Lighthouse |
| INP | <= 200 ms | tareas largas, handlers costosos, re-renders masivos, hidratación | TBT, interacciones scriptadas |
| CLS | <= 0,1 | imágenes sin dimensiones, contenido inyectado arriba, fuentes, banners | CLS de Lighthouse |

- Identifica el elemento LCP y los desplazamientos de CLS en el informe de Lighthouse o en DevTools.
- Campo solo si hay RUM/CrUX; si no, decláralo como limitación.

## Imágenes y medios

- [ ] Tamaños responsive (`srcset`/`sizes`), formatos modernos, compresión adecuada.
- [ ] Imagen LCP sin lazy y con `fetchpriority="high"`; resto lazy.
- [ ] Vídeos sin autoplay pesado en la carga inicial.

## Caché en cliente

- [ ] Datos reutilizados entre vistas cacheados con invalidación clara (stale-while-revalidate, TTL).
- [ ] Service worker: estrategia de caché revisada; no sirve versiones obsoletas indefinidamente.
