# Recetas de Playwright ad hoc

Úsalas cuando no haya herramientas de navegador en la plataforma y el proyecto no tenga una suite E2E reutilizable. Si el proyecto ya tiene Playwright configurado, prefiere escribir un spec temporal con su configuración. Adapta al proyecto.

## 1. Entorno temporal fuera del repo

```bash
WORK=$(mktemp -d)/pw && mkdir -p "$WORK/shots" && cd "$WORK"
npm init -y >/dev/null && npm i -D playwright@latest >/dev/null   # descarga: requiere autorización
npx playwright install chromium                                   # descarga: requiere autorización
```

Si el repo ya tiene `playwright` en node_modules, puedes reutilizarlo sin instalar: `NODE_PATH=<repo>/node_modules node script.mjs`.

## 2. Script base: flujo + consola + red + capturas

```js
// $WORK/check.mjs  — ejecutar: BASE_URL=http://localhost:4200 node check.mjs
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL;
const OUT = process.env.OUT ?? './shots';
const issues = { console: [], pageErrors: [], failedRequests: [], badResponses: [] };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

page.on('console', m => ['error', 'warning'].includes(m.type()) && issues.console.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', e => issues.pageErrors.push(e.message));
page.on('requestfailed', r => issues.failedRequests.push(`${r.method()} ${r.url()} ${r.failure()?.errorText}`));
page.on('response', r => r.status() >= 400 && issues.badResponses.push(`${r.status()} ${r.request().method()} ${r.url()}`));

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.screenshot({ path: `${OUT}/01-home.png`, fullPage: true });

// Flujo: usa selectores por rol/texto, como un usuario
await page.getByRole('link', { name: /productos/i }).click();
await page.getByRole('textbox', { name: /buscar/i }).fill('camiseta');
await page.keyboard.press('Enter');
await page.getByRole('list', { name: /resultados/i }).waitFor();
await page.screenshot({ path: `${OUT}/02-resultados.png`, fullPage: true });

console.log(JSON.stringify(issues, null, 2));
await browser.close();
```

Selectores: `getByRole`, `getByLabel`, `getByText` antes que CSS. Si un elemento no es localizable por rol o etiqueta, anótalo para `aitk-ui-review` (accesibilidad).

## 3. Capturar una petición concreta

```js
const [resp] = await Promise.all([
  page.waitForResponse(r => r.url().includes('/api/orders') && r.request().method() === 'POST'),
  page.getByRole('button', { name: /pagar/i }).click(),
]);
console.log(resp.status(), resp.request().postDataJSON(), await resp.json().catch(() => null));
```

No imprimas tokens, cookies ni datos personales en los logs del informe.

## 4. Simular errores de red y latencia

```js
await page.route('**/api/orders', r => r.fulfill({ status: 500, body: '{"error":"x"}' }));  // error de servidor
await page.route('**/api/items', async r => { await new Promise(s => setTimeout(s, 3000)); r.continue(); }); // carga lenta
await context.setOffline(true);  // offline; luego setOffline(false) para probar recuperación
await page.unroute('**/api/orders');
```

Sirve para verificar estados de error, carga y recuperación sin tocar el backend.

## 5. Viewports

```js
const viewports = { mobile: { width: 375, height: 812 }, tablet: { width: 768, height: 1024 }, desktop: { width: 1440, height: 900 } };
for (const [name, vp] of Object.entries(viewports)) {
  await page.setViewportSize(vp);
  await page.goto(`${BASE}/ruta-afectada`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/ruta-${name}.png`, fullPage: true });
}
```

Para emulación móvil completa (touch, user agent): `browser.newContext({ ...devices['iPhone 13'] })` importando `devices` de `playwright`.

## 6. Preferencias del sistema

```js
await page.emulateMedia({ colorScheme: 'dark' });      // modo oscuro
await page.emulateMedia({ reducedMotion: 'reduce' });  // movimiento reducido
```

## 7. Autenticación de prueba

- Usa el flujo de login con credenciales de prueba del proyecto (seeds, fixtures, `.env.example`), nunca credenciales reales.
- Guarda el estado para reutilizarlo en la sesión: `await context.storageState({ path: `${WORK}/auth.json` })` y `browser.newContext({ storageState: ... })`. Bórralo al terminar.

## 8. Comparar base y head

Arranca cada revisión en su worktree y puerto, ejecuta el mismo script con `BASE_URL` y `OUT` distintos y compara capturas (ver `aitk-ui-review/references/visual-comparison.md`).

## 9. Limpieza

```bash
rm -rf "$WORK/auth.json"          # siempre
# conserva $WORK/shots si el informe cita capturas; elimina el resto del directorio al cerrar la tarea
```

Cierra el navegador (`browser.close()`) aunque el script falle: envuelve el flujo en `try/finally`.
