# Descubrimiento de herramientas

Elige la primera opción disponible y suficiente. Registra en el informe cuál usaste y por qué.

## Orden de prioridad

### 1. Herramientas del proyecto

```bash
ls playwright.config.* cypress.config.* wdio.conf.* detox.config.* .maestro 2>/dev/null
jq '.scripts | with_entries(select(.key|test("e2e|test|serve|start|dev")))' package.json 2>/dev/null
rg -l "playwright|cypress|webdriver|maestro|xcuitest" --glob '!node_modules' -g '*.{json,md,yml}' | head
```

Ventajas: ya tienen configuración de baseURL, usuarios de prueba, fixtures y arranque del servidor (`webServer` en Playwright). Úsalas aunque te resulte más cómoda otra herramienta.

### 2. Herramientas configuradas en la plataforma actual

Comprueba qué herramientas tienes ya disponibles en esta sesión de agente, por ejemplo:

- Navegador integrado del cliente (pestañas de preview, herramientas de navegación, capturas, consola, red).
- Playwright MCP o Chrome DevTools MCP si están configurados.
- Herramientas de simulador iOS o de control de escritorio que exponga la plataforma.

Se usan sin instalar nada. Respeta sus permisos: si piden autorización para un sitio, solo localhost o entornos de test autorizados.

### 3. Herramientas disponibles globalmente

```bash
npx --no-install playwright --version 2>/dev/null   # ya instalado en el proyecto o en caché
which chromium google-chrome 2>/dev/null; ls /Applications | grep -i chrome
xcrun simctl list devices available | head          # iOS
which adb emulator 2>/dev/null                       # Android
```

`npx playwright` puede necesitar descargar navegadores (`npx playwright install chromium`): eso es una descarga; pide autorización si no está ya en caché.

### 4. Otras alternativas locales autorizadas

- `curl -sI`/`curl -s` para comprobar que el servidor responde, cabeceras y HTML inicial (no sustituye la prueba interactiva).
- Herramientas que el usuario indique explícitamente.

## Reglas

- No instales MCPs, extensiones del navegador ni dependencias globales sin autorización explícita del usuario.
- No añadas dependencias al proyecto para revisar: si hace falta Playwright y no está, usa un directorio temporal fuera del repo (ver `playwright-recipes.md`), previa autorización si implica descarga.
- No uses el perfil personal del navegador del usuario ni sus sesiones iniciadas para probar; usa contextos limpios y credenciales de prueba del proyecto.
- Una sola sesión de navegador para todas las dimensiones (funcional, UX, accesibilidad, SEO).

## Cuándo es BLOCKED

| Situación | Qué reportar |
|---|---|
| Ninguna herramienta de navegador disponible ni autorizada | "BLOCKED: sin herramienta de navegador; se necesita X (p. ej. autorizar `npx playwright install chromium`)" |
| La app no arranca | Comando ejecutado + últimas líneas del error |
| Requiere credenciales/datos de prueba que no existen en el proyecto | Qué flujo y qué rol faltan |
| Requiere servicios externos no disponibles en local | Qué servicio y qué flujo queda sin verificar |

Tras un BLOCKED parcial, sigue con los flujos que sí se puedan probar.

## Arranque y comprobación del servidor

1. Comprueba si el puerto está ocupado (`lsof -iTCP:<puerto> -sTCP:LISTEN`). Si lo está y no lo arrancaste tú, usa otro puerto; no mates ese proceso.
2. Arranca en segundo plano redirigiendo logs a un temporal y guarda el PID.
3. Espera a que responda (`curl -s -o /dev/null -w '%{http_code}' http://localhost:<puerto>`), con un límite de tiempo.
4. Revisa el log del build (`tail`/`grep -i error`) antes de navegar.
5. Al terminar, detén solo ese PID.
