# Pruebas automáticas y manuales en web

Se ejecutan en la sesión de navegador de `aitk-browser-testing`, sobre el build verificado por SHA. Comandos y snippets de ejemplo: adapta al proyecto.

## 1. Automático con axe

Prioridad: tests de accesibilidad del proyecto → `@axe-core/playwright`/`jest-axe`/`cypress-axe` ya instalados → inyección de axe-core en la herramienta de navegador disponible.

```js
// Playwright con @axe-core/playwright (si el proyecto lo tiene)
import AxeBuilder from '@axe-core/playwright';
const r = await new AxeBuilder({ page })
  .include('#zona-afectada')                       // limita al componente cambiado si procede
  .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
  .analyze();
console.log(r.violations.map(v => `${v.impact} ${v.id} (${v.nodes.length}) ${v.helpUrl}`).join('\n'));
```

```js
// Inyección en una página ya abierta si axe-core está en node_modules del proyecto
await page.addScriptTag({ path: require.resolve('axe-core') });
const res = await page.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag22aa'] })).violations);
```

- Ejecuta axe en cada estado relevante: tras abrir el modal, con errores de formulario visibles, con el menú desplegado. Un análisis de la página en reposo no cubre los estados.
- Revisa también `incomplete` (necesitan comprobación manual, típicamente contraste sobre imágenes).
- Compara con la base si hay muchas violaciones, para separar introducidas de preexistentes.
- Lighthouse (complementario): `npx lighthouse <url> --only-categories=accessibility --output=json --output-path=$TMP/lh.json --chrome-flags="--headless"`.

## 2. Teclado

1. Recarga la página, pulsa Tab desde el principio y anota el orden de foco en la zona afectada.
2. Comprueba que cada elemento interactivo recibe foco, en un orden coherente con el visual, y que el foco es visible (captura).
3. Activa cada control con Enter/Espacio; en componentes compuestos (pestañas, menús, listbox, radio) usa flechas, Home/End y Esc según el patrón ARIA APG correspondiente.
4. Comprueba que no hay elementos ocultos que reciben foco (menús cerrados, contenido fuera de pantalla).
5. Verifica que el foco no queda tapado por cabeceras fijas o banners (2.4.11).

```js
// Registrar orden de foco
const order = [];
for (let i = 0; i < 25; i++) {
  await page.keyboard.press('Tab');
  order.push(await page.evaluate(() => { const e = document.activeElement; return `${e.tagName.toLowerCase()} ${e.getAttribute('aria-label') ?? e.textContent?.trim().slice(0, 40)}`; }));
}
```

## 3. Gestión del foco y modales

- Al abrir un diálogo: el foco entra en él (primer elemento o título), Tab y Shift+Tab quedan dentro, Esc lo cierra si el patrón lo permite, el fondo es inerte (`inert` o `aria-modal="true"`), y al cerrar el foco vuelve al disparador.
- Tras navegar entre rutas en una SPA: el foco se mueve al contenido principal o al título, y `document.title` cambia.
- Tras borrar un elemento de una lista: el foco va a un elemento lógico, no se pierde en `body`.

## 4. Lector de pantalla y árbol de accesibilidad

- Si hay lector disponible (VoiceOver en macOS: Cmd+F5; NVDA en Windows), recorre la zona afectada y anota lo que se anuncia: nombre, rol, estado.
- Si no lo hay, inspecciona el árbol de accesibilidad con la herramienta de navegador (snapshot de accesibilidad, panel de accesibilidad de DevTools) y marca la prueba con lector como no verificada.
- Comprueba: nombre accesible coherente con el texto visible (2.5.3), estados dinámicos (`aria-expanded`, `aria-selected`, `aria-pressed`, `aria-invalid`) que se actualizan, encabezados y landmarks.
- Regiones vivas: mensajes de éxito, error y resultados asíncronos dentro de `role="status"`, `role="alert"` o `aria-live` presentes en el DOM antes de cambiar su contenido.

## 5. Contraste

- Usa el resultado de axe para texto sobre fondos sólidos.
- Mide manualmente texto sobre imágenes, degradados, estados hover/focus/disabled y elementos no textuales (bordes de input, iconos, indicador de foco: 3:1).
- Calcula con los colores computados (`getComputedStyle`) y una herramienta de contraste; anota los valores en el hallazgo.

## 6. Zoom, reflow y espaciado

- Zoom 200 % del navegador: sin texto cortado ni solapado (1.4.4).
- Viewport de 320 px de ancho: sin scroll horizontal en contenido de texto (1.4.10).
- Espaciado de texto (1.4.12): inyecta y comprueba que nada se recorta.

```js
await page.addStyleTag({ content: `* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }` });
```

## 7. Tamaño de objetivos

```js
// Lista objetivos interactivos menores de 24×24 px en la zona afectada (revisa luego excepciones y espaciado)
await page.$$eval('a, button, input, select, [role=button], [tabindex]', els => els
  .map(e => ({ e: e.outerHTML.slice(0, 80), r: e.getBoundingClientRect() }))
  .filter(x => x.r.width > 0 && (x.r.width < 24 || x.r.height < 24)));
```

## 8. Preferencias y estados

- `prefers-reduced-motion: reduce` (`page.emulateMedia({ reducedMotion: 'reduce' })`): animaciones grandes o parallax se reducen o eliminan.
- Modo oscuro y modo de alto contraste forzado si el proyecto los soporta: los indicadores de foco y los bordes siguen visibles.
- Estados deshabilitados: comunicados (`disabled` o `aria-disabled`), y no son la única vía para explicar por qué no se puede continuar.

## 9. Componentes personalizados

Para cada componente que reimplemente un control nativo, compara con el patrón de ARIA Authoring Practices: rol, propiedades, interacción de teclado y gestión del foco. Si el proyecto tiene una librería de componentes accesibles, el hallazgo suele ser "usar el componente existente".

## 10. Registro de evidencias

Por prueba: qué se hizo, en qué pantalla/estado, qué se observó y ruta de la captura. Separa en el informe: automático, manual verificado y no verificado.
