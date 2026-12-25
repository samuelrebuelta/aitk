# Navegador, MCP y simuladores

Los agentes descubren qué pueden usar en este orden:

1. Herramientas del proyecto (scripts de E2E, Playwright del repo, configuraciones de lanzamiento).
2. Herramientas ya configuradas en la plataforma (navegador integrado, MCP de navegador, extensiones).
3. Herramientas globales disponibles (`npx playwright`, Xcode, `adb`).
4. Alternativas locales autorizadas (`curl` para HTML/HTTP).

El toolkit **no instala** MCP, extensiones ni navegadores, y no guarda credenciales de MCP. Si falta una capacidad, la validación queda `BLOCKED` con el motivo y el agente continúa con lo demás. `aitk doctor` muestra qué hay disponible (solo nombres de MCP, nunca su configuración).

## Configurar automatización de navegador

| Plataforma | Opciones |
|---|---|
| Claude Code | Navegador integrado de la app de escritorio o Claude in Chrome si los tienes; o un MCP de Playwright: `claude mcp add playwright -- npx @playwright/mcp@latest` (ámbito usuario con `-s user`) |
| Codex | Plugins de navegador de la app (`browser`, `chrome`) si están activos; o MCP: `codex mcp add playwright -- npx @playwright/mcp@latest` |
| OpenCode | Bloque `mcp` en `opencode.json(c)`: `{"playwright": {"type": "local", "command": ["npx", "-y", "@playwright/mcp@latest"]}}` |

Sin MCP, los agentes pueden usar Playwright directamente con un script temporal fuera del repositorio (`aitk-browser-testing/references/playwright-recipes.md`). Instalar navegadores de Playwright (`npx playwright install chromium`) descarga binarios: hazlo tú o autorízalo explícitamente.

## Simuladores iOS

Requiere Xcode. Comprobación: `xcrun simctl list devices available`. Los agentes arrancan un simulador, instalan la build del proyecto, la lanzan y capturan pantallas con `xcrun simctl io booted screenshot`. Apagan (y, si lo crearon, borran) solo los simuladores que hayan creado. Ver `aitk-browser-testing/references/native-simulators.md`.

## Emuladores Android

Requiere Android SDK (`adb`, `emulator`). Mismo criterio: solo emuladores ya existentes o creados para la tarea, detenidos al terminar.

## Reglas

- Solo entornos locales o de pruebas autorizados; nunca datos reales ni operaciones destructivas en producción.
- Verificar que la build ejecutada corresponde al código revisado (SHA, worktree, build reciente).
- Otra rama → worktree temporal; nunca cambiar la rama activa del usuario.
- Capturas fuera del repositorio (directorio temporal); no se versionan.
- Detener solo los procesos que el agente arrancó.
