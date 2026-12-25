# Checks de SEO para SSR, SSG e hidratación

Aplica si alguna ruta se renderiza en servidor, se prerenderiza o depende de JS para mostrar contenido.
Los comandos son ejemplos: adapta al proyecto.

## 1. Identificar el modo por ruta

- Busca la config de render: p. ej. `angular.json` (`ssr`, `prerender`, `outputMode`), `app.routes.server.ts`
  (`RenderMode.Server/Prerender/Client`), `next.config.*`, `getStaticProps`/`generateStaticParams`,
  `nuxt.config.*` (`routeRules`), `astro.config.*` (`output`).
- Anota en una tabla: ruta, modo (SSR/SSG/CSR/híbrido), fuente de datos, si es indexable.
- Una ruta indexable en CSR puro es un riesgo: verifica qué llega en el HTML inicial antes de concluir.

## 2. Contenido indexable antes de JS

```bash
curl -sL -A "Mozilla/5.0 (compatible; Googlebot/2.1)" <url> -o /tmp/ssr.html
grep -c '<h1' /tmp/ssr.html; grep -oE '<a [^>]*href="/[^"]*"' /tmp/ssr.html | head
```

- [ ] H1, texto principal, enlaces internos y datos clave (precio, título, fecha) presentes en `/tmp/ssr.html`.
- [ ] No hay placeholders de carga (`Loading…`, skeletons) en lugar del contenido.
- [ ] El estado transferido (p. ej. TransferState, `__NEXT_DATA__`, `window.__NUXT__`) no sustituye al HTML visible.

## 3. Metadatos generados en servidor

- [ ] `<title>`, meta description, canonical, meta robots, hreflang, Open Graph y JSON-LD están en el HTML del servidor
      con valores de la página concreta, no los genéricos de la plantilla `index.html`.
- [ ] Los metadatos se fijan antes de serializar la respuesta (no tras una llamada asíncrona que el servidor no espera).
- [ ] Canonical construido con el host público correcto, no `localhost` ni el host interno del servidor.

## 4. Códigos HTTP desde el servidor

- [ ] Recurso no encontrado → el servidor responde 404/410 (no 200 con componente "No encontrado").
- [ ] Contenido movido → 301/308 desde el servidor o el edge, no redirect en cliente (`window.location`, router).
- [ ] Error de datos en SSR → 5xx o fallback controlado, nunca 200 con página vacía.
- [ ] Rutas prerenderizadas inexistentes no generan HTML 200 por el fallback de SPA.

```bash
curl -s -o /dev/null -w '%{http_code}\n' <origen>/producto/id-inexistente
```

## 5. Diferencias servidor vs cliente

Compara el HTML inicial con el DOM tras hidratar (captura del DOM vía aitk-browser-testing):

```bash
# Normaliza y compara solo lo relevante (head + texto visible), no el HTML entero
grep -oE '<(title|h1|h2)[^>]*>[^<]*' /tmp/ssr.html > /tmp/ssr.txt
grep -oE '<(title|h1|h2)[^>]*>[^<]*' /tmp/dom.html > /tmp/dom.txt
diff /tmp/ssr.txt /tmp/dom.txt
```

- [ ] El cliente no cambia title/canonical/robots respecto al servidor (salvo cambios intencionados y documentados).
- [ ] No se elimina contenido del servidor al hidratar (p. ej. por condiciones `isPlatformBrowser` o feature flags).
- [ ] No se duplica contenido (bloques renderizados dos veces, listas re-anexadas).
- [ ] Contenido personalizado (geo, sesión, A/B) no produce HTML distinto para el bot sin estrategia definida (cloaking).

## 6. Hidratación

- [ ] Sin errores ni warnings de hidratación en consola (mismatch de nodos, texto distinto, atributos distintos).
- [ ] Fechas, números aleatorios, zonas horarias y `Date.now()` no generan diferencias servidor/cliente.
- [ ] Componentes que solo existen en cliente no desplazan el layout al montarse (CLS).
- [ ] Hidratación parcial/diferida (islands, `@defer`, lazy hydration) no bloquea enlaces necesarios para el rastreo.

## 7. Contenido diferido

- [ ] Bloques diferidos (`@defer`, lazy components, `IntersectionObserver`) no contienen contenido SEO relevante,
      o tienen fallback renderizado en servidor.
- [ ] Paginación e infinite scroll exponen URLs rastreables con enlaces `<a href>`.

## 8. Caché y edge

- [ ] Cabeceras `Cache-Control`/`Vary` no sirven a usuarios o bots HTML de otro idioma o sesión.
- [ ] Las respuestas 404/5xx no se cachean como 200 en CDN.
- [ ] TTFB razonable en SSR; si es alto, deriva el análisis a aitk-performance.

## Clasificación orientativa

| Problema | Gravedad |
| --- | --- |
| Rutas indexables sin contenido en HTML inicial | high/critical según alcance |
| Soft-404 sistemático | high |
| Metadatos genéricos de plantilla en todas las rutas SSR | high |
| Canonical con host interno | critical si afecta a todo el sitio |
| Mismatch de hidratación sin impacto en contenido | low/medium |
