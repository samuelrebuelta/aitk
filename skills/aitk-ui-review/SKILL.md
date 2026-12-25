---
name: aitk-ui-review
description: "Cuando un cambio altera lo que ve o usa la persona (pantallas, componentes, estilos, textos, navegación) o las rutas, metadatos y renderizado de una web pública. Revisa en una sola sesión de navegador o simulador tres dimensiones: UX y visual frente al design system, accesibilidad WCAG 2.2 AA y SEO técnico."
---

# Revisión de interfaz: UX, accesibilidad y SEO

## Propósito

Detectar, con capturas y mediciones sobre la app en ejecución, los defectos que un cambio introduce en lo que ve y usa la persona: desviaciones visuales y de UX, barreras de accesibilidad y problemas de rastreo e indexación. Las tres dimensiones comparten build (verificado por SHA), sesión de `aitk-browser-testing` y vocabulario de informe; cada una tiene su propio estado.

## Cuándo usarla

| Dimensión | Aplica cuando | Referencias |
| --- | --- | --- |
| **UX/visual** | El cambio altera pantallas, componentes, estilos, textos, navegación o datos mostrados (también indirectamente); regresiones frente a la base; implementar un diseño. | [ux-checklist](references/ux-checklist.md), [visual-comparison](references/visual-comparison.md) |
| **Accesibilidad** | Siempre que cambie interfaz, navegación, contenido o interacción: formularios, modales, contenido dinámico, componentes personalizados (menús, pestañas, carruseles, diálogos). | [manual-testing](references/manual-testing.md), [wcag-22-aa-checklist](references/wcag-22-aa-checklist.md); en nativo o híbrido, [native-accessibility](references/native-accessibility.md) |
| **SEO técnico** | Solo en páginas web públicas e indexables, si el cambio toca rutas, plantillas, `<head>`, metadatos, redirects, `robots.txt`, sitemap, i18n o el modo de renderizado; o se pide una auditoría SEO. | [seo-checklist](references/seo-checklist.md); con SSR, SSG, prerender o hidratación, [ssr-rendering-checks](references/ssr-rendering-checks.md) |

Las dimensiones que no apliquen quedan SKIPPED con el motivo en una línea. Mandan el design system, el objetivo de conformidad (nivel WCAG, normativa) y las guías SEO del proyecto si existen.

## Cuándo no usarla

- Sin efecto visible ni indexable tras el análisis de impacto: todo SKIPPED.
- SEO en apps nativas, áreas tras login, herramientas internas o apps `noindex` a propósito; copywriting, keywords o competencia.
- Rendimiento percibido medido (LCP, CLS, jank): `aitk-performance`.
- Auditorías legales o certificaciones de conformidad: requieren auditoría experta y pruebas con usuarios.

## Metodología

### Común

1. **Alcance**: pantallas, componentes y rutas afectados según el análisis de impacto, con sus estados (normal, carga, vacío, error, datos largos o extremos, hover, foco, pulsado, deshabilitado, abierto/cerrado).
2. **Sesión**: reutiliza la de `aitk-browser-testing` (mismo build). Usa build local o de preview, nunca producción sin autorización. Sin app ejecutable, UX queda BLOCKED (no se evalúa leyendo CSS); el análisis estático de accesibilidad y el HTML inicial de SEO se reportan igualmente.
3. **No modifiques código de producción** ni apliques correcciones automáticas en modo revisión o auditoría.
4. **Informe** con `aitk-code-review/references/report-template.md`: un estado por dimensión y hallazgos con gravedad.

### UX/visual

1. **Fuentes de verdad, en orden**: design system y tokens → diseños enlazados en la issue o PR (Figma si hay acceso) → documentación de producto → comportamiento en la base → Apple HIG o Material en nativo. Sin ninguna, dilo y limítate a defectos objetivos y consistencia con el resto de la app.
2. **Capturas** de cada pantalla y estado en los viewports relevantes (o los breakpoints del proyecto) y en modo oscuro si existe; fuera del repo.
3. **Comparar con la base** cuando sea viable: mismo flujo, datos y viewports, lado a lado ([visual-comparison](references/visual-comparison.md)). Toda diferencia no explicada por la intención del cambio es candidata a regresión.
4. **Revisar** con [ux-checklist](references/ux-checklist.md): espaciado, alineación, tipografía, color, jerarquía, layout, consistencia, navegación, feedback, estados, responsive.
5. **Clasificar**: *defecto objetivo* (incumple design system o diseño, regresión, contenido cortado o solapado, estado ausente, interacción sin feedback, inconsistencia con componentes equivalentes) frente a *oportunidad de mejora* (no bloqueante, va aparte, nunca justifica REQUEST CHANGES). Cita la fuente de verdad incumplida.

### Accesibilidad (WCAG 2.2 AA salvo que el proyecto fije otro nivel; anótalo)

1. **Estático sobre el diff**: elementos nativos (`button`, `a`, `label`, `nav`, encabezados en orden) frente a `div` clicables; ARIA válido y necesario («no ARIA es mejor que mala ARIA»); nombres accesibles en controles, iconos y enlaces; `alt` (vacío si es decorativa); etiquetas asociadas, errores con `aria-describedby`, `autocomplete` en datos personales; en nativo, `accessibilityLabel`/`contentDescription`, traits/roles y agrupación.
2. **Automático**: axe-core en pantallas y estados afectados (`@axe-core/playwright`, `jest-axe`, extensión o inyección del script), Lighthouse como complemento y los tests de accesibilidad del proyecto.
3. **Manual** con [manual-testing](references/manual-testing.md): teclado, orden y visibilidad del foco, gestión y trampa de foco en modales, anuncios y regiones vivas, contraste que axe no resuelve, tamaño de objetivos, zoom 200 % y reflow a 320 px, `prefers-reduced-motion`.
4. **Nativo** con [native-accessibility](references/native-accessibility.md): VoiceOver, TalkBack, Dynamic Type o escala de fuente, orden de lectura, acciones accesibles, Accessibility Inspector.
5. **Clasificar** con [wcag-22-aa-checklist](references/wcag-22-aa-checklist.md): criterio WCAG solo si es fiable, introducido frente a preexistente (compara con la base si hay duda) y gravedad según impida, dificulte o moleste al completar la tarea. Separa resultados estáticos, automáticos y manuales.

### SEO técnico

1. **Aplicabilidad**: web pública, sin `noindex` global, sin login. Si no aplica, SKIPPED con el motivo y termina.
2. **Alcance**: en cambios, mapea `git diff --name-only <base>...HEAD` a rutas; en auditoría, muestra representativa (home, listado, detalle, 404, URL con parámetros, una por idioma).
3. **Stack y renderizado**: detecta framework y config (`angular.json` con `ssr`/`prerender`, `next.config.*`, `nuxt.config.*`, `astro.config.*`, servidor Node) y anota por ruta SSR, SSG, CSR o híbrido.
4. **HTML inicial sin JS**: `curl -sL -D - -o <tmp>/page.html -A "Mozilla/5.0 (compatible; Googlebot/2.1)" <url>`. Revisa código HTTP, redirects, `X-Robots-Tag`, `<title>`, meta description, canonical, meta robots, hreflang, Open Graph, JSON-LD y si H1, texto y enlaces ya están en el HTML.
5. **DOM hidratado** desde la sesión de navegador: compáralo con el HTML inicial (metadatos cambiados, contenido duplicado o eliminado, errores de hidratación en consola).
6. **Globales y estados**: `robots.txt` y sitemap declarado (URLs válidas, 200, canónicas, sin `noindex`); enlaces internos de la muestra; una URL inexistente devuelve 404 real.
7. **Lighthouse** (`npx lighthouse <url> --only-categories=seo,performance --output=json --quiet`) como dato de laboratorio; CrUX o Search Console solo si están disponibles. Recorre las checklists y separa problemas demostrados de hipótesis.

## Criterios de validación

- **UX** — PASS: pantallas y estados afectados revisados con capturas en los viewports relevantes, sin defectos objetivos medium o superiores. FAIL: defecto objetivo confirmado con captura y fuente de verdad. BLOCKED: no se ejecuta la app, faltan diseños imprescindibles o datos para mostrar los estados. Nunca inventes requisitos de diseño ni conviertas gustos en defectos.
- **Accesibilidad** — PASS: estático, automático y manual sin barreras introducidas medium o superiores. Un pase automático solo nunca es PASS: «sin incidencias automáticas; verificación manual pendiente» e INCONCLUSIVE si falta la manual. FAIL: barrera confirmada (control inaccesible por teclado, sin nombre accesible, foco perdido al abrir un modal, contraste medido insuficiente). Nunca declares conformidad WCAG: informa de lo verificado y lo no verificado.
- **SEO** — cada URL indexable devuelve 200 con un único `<title>` y un único canonical coherentes en el HTML inicial; 404/410 desde el servidor (no soft-404); redirects 301/308 sin cadenas largas; contenido y enlaces sin JS (o CSR aceptado conscientemente); sin diferencias dañinas servidor/hidratado; `robots.txt`, meta robots, `X-Robots-Tag` y sitemap coherentes. Gravedad orientativa: desindexación o bloqueo masivo = critical; canonical o hreflang erróneo en plantilla = high; metadato ausente en una página = medium; cosmético = low.
- **Evidencias**: rutas de capturas por pantalla, estado y viewport (pares base/head si se comparó); herramienta y versión con resultado resumido (violaciones por regla e impacto); pasos de teclado, orden de foco y contraste medidos; comandos con extracto relevante (cabeceras, fragmento de `<head>`, código HTTP), no el HTML completo; Lighthouse marcado como laboratorio (dispositivo, throttling, fecha).
- Cada hallazgo indica ubicación (pantalla, URL, selector o archivo:línea), criterio o fuente incumplida, cómo reproducirlo y si es demostrado o hipótesis.

## Herramientas y alternativas

- Navegador o simulador elegido en `aitk-browser-testing` (capturas, viewports, modo oscuro, árbol de accesibilidad, DOM).
- Diseños: MCP o API de Figma si están autorizados; si no, capturas o enlaces del usuario. Storybook o catálogo de componentes para comparar variantes; diff de píxeles solo si el proyecto ya lo usa.
- Accesibilidad: `jest-axe`, `@axe-core/playwright`, `cypress-axe`, `eslint-plugin-jsx-a11y` o reglas de Angular ESLint; Lighthouse; en nativo, Accessibility Inspector, `performAccessibilityAudit()` en XCUITest, Accessibility Scanner y TalkBack. Sin lector de pantalla real, inspecciona el árbol (nombre, rol, estado) y marca esa prueba como no verificada.
- SEO: `curl`, `grep`/`xmllint --html`, validador de Schema.org o Rich Results si hay red, `linkinator` o `lychee` si existen. Sin herramienta para un check: BLOCKED con motivo y sigue.

## Limitaciones

- Sin design system ni diseños solo se detectan defectos objetivos e inconsistencias; la estética no es verificable ni bloqueante. Las diferencias de renderizado entre máquinas no son defectos.
- Las herramientas automáticas de accesibilidad detectan solo una parte; la experiencia real con tecnologías de apoyo no se reproduce sin dispositivos y usuarios reales; el contraste sobre imágenes o degradados es aproximado.
- Lighthouse alto no garantiza ranking ni indexación; laboratorio no equivale a campo; sin Search Console no se sabe cómo indexa Google, y un navegador local solo aproxima a su renderizador.
