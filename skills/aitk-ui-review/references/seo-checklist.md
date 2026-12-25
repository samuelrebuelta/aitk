# Checklist de SEO técnico

Marca cada check como PASS/FAIL/SKIPPED/BLOCKED con evidencia. Los comandos son ejemplos: adapta al proyecto.

## Metadatos on-page

- [ ] `<title>` único por página, descriptivo, sin duplicar entre URLs distintas (~50-60 caracteres orientativo).
- [ ] Meta description presente y única en páginas clave (~150-160 caracteres orientativo).
- [ ] `<link rel="canonical">` absoluto, único, apunta a la versión 200 indexable (no a redirects ni a 404).
- [ ] `<html lang>` correcto para el idioma del contenido.
- [ ] Viewport móvil declarado.

Extracción rápida:

```bash
grep -oiE '<title>[^<]*</title>|<meta[^>]+(description|robots)[^>]*>|<link[^>]+canonical[^>]*>' /tmp/page.html
```

## Estructura y HTML semántico

- [ ] Un único H1 que describe la página; jerarquía H2-H6 sin saltos sin sentido.
- [ ] Landmarks semánticos (`header`, `nav`, `main`, `footer`, `article`) en lugar de solo `div`.
- [ ] Enlaces como `<a href>` rastreables, no `onclick` sobre elementos no enlazables.
- [ ] Texto principal en HTML, no en imágenes o canvas.

## Indexabilidad

- [ ] `robots.txt` existe, devuelve 200 y no bloquea rutas públicas, CSS ni JS necesarios para renderizar.
- [ ] `robots.txt` declara el sitemap (`Sitemap: https://...`).
- [ ] Meta robots y cabecera `X-Robots-Tag` coherentes; sin `noindex` accidental en páginas públicas.
- [ ] Entornos de preview/staging sí bloqueados (`noindex` o auth) y producción no.
- [ ] Páginas con `noindex` no aparecen en el sitemap ni son destino de canonical.

```bash
curl -sI <url> | grep -i x-robots-tag
curl -s <origen>/robots.txt
```

## Sitemap

- [ ] XML válido, accesible, con URLs absolutas y canónicas que devuelven 200.
- [ ] Sin URLs con parámetros de tracking, redirects ni 404.
- [ ] Índice de sitemaps si supera 50.000 URLs o 50 MB.
- [ ] `lastmod` refleja cambios reales (no la fecha de build en todas las URLs).

```bash
curl -s <origen>/sitemap.xml | grep -oE '<loc>[^<]+' | sed 's/<loc>//' | head -50 \
  | while read u; do echo "$(curl -s -o /dev/null -w '%{http_code}' "$u") $u"; done
```

## Datos estructurados (Schema.org)

- [ ] JSON-LD válido (parsea como JSON) y con el `@type` adecuado (Product, Article, BreadcrumbList, Organization…).
- [ ] Los datos marcados coinciden con el contenido visible.
- [ ] Presente en el HTML inicial si la página es SSR/SSG.
- [ ] Sin marcado de tipos que la página no representa.

## Internacionalización (hreflang)

- [ ] Cada versión enlaza a todas las demás y a sí misma; enlaces recíprocos.
- [ ] Códigos válidos (`es`, `es-ES`, `en-GB`); `x-default` cuando hay selector de idioma.
- [ ] Las URLs de hreflang son canónicas y devuelven 200.
- [ ] Canonical de cada idioma apunta a sí mismo, no a la versión de otro idioma.

## Enlaces, redirects y códigos HTTP

- [ ] Enlaces internos sin 4xx/5xx en la muestra.
- [ ] Redirects permanentes con 301/308; temporales (302/307) solo si son realmente temporales.
- [ ] Sin cadenas de más de un salto ni bucles; HTTP→HTTPS y variante www/no-www unificadas.
- [ ] URL inexistente devuelve 404/410 real, no 200 con mensaje de error (soft-404).
- [ ] Errores de servidor devuelven 5xx (y no se cachean como 200).

```bash
curl -sIL -o /dev/null -w '%{http_code} %{num_redirects} %{url_effective}\n' <url>
curl -s -o /dev/null -w '%{http_code}\n' <origen>/ruta-que-no-existe-xyz
```

## Contenido duplicado y URLs

- [ ] Una sola URL canónica por contenido (barra final, mayúsculas, `index.html`, parámetros).
- [ ] Parámetros de filtros/orden/paginación: canonical o `noindex` según la estrategia del proyecto.
- [ ] Paginación con URLs rastreables (no solo scroll infinito sin enlaces).
- [ ] URLs legibles, estables, sin IDs de sesión.

## Contenido cargado de forma diferida

- [ ] Contenido relevante para SEO no depende de scroll, clic o interacción para cargarse.
- [ ] Lazy loading de imágenes con `loading="lazy"` o equivalente, sin ocultar la imagen LCP.

## Imágenes

- [ ] `alt` descriptivo en imágenes de contenido; vacío en decorativas.
- [ ] Dimensiones (`width`/`height`) para evitar CLS; formatos modernos (WebP/AVIF) si el stack lo permite.
- [ ] Imagen LCP sin `loading="lazy"` y con prioridad (`fetchpriority="high"` o preload) si aplica.

## Open Graph y redes sociales

- [ ] `og:title`, `og:description`, `og:image` (URL absoluta, accesible), `og:url` canónica, `og:type`.
- [ ] `twitter:card` si el proyecto lo usa.
- [ ] Generados en servidor para páginas compartibles (los scrapers sociales no ejecutan JS).

## Core Web Vitals (laboratorio)

- [ ] LCP, CLS y TBT (proxy de INP en laboratorio) dentro de umbrales: LCP <= 2,5 s, CLS <= 0,1, INP <= 200 ms.
- [ ] Indica dispositivo, throttling y número de ejecuciones; para análisis profundo usa aitk-performance.
