---
name: aitk-browser-testing
description: "Cuando un cambio afecta a la UI, directa o indirectamente, y hay que verla funcionar. Arranca la app en un entorno local o autorizado y recorre los flujos afectados como un usuario real en navegador, simulador iOS o emulador Android: interacciones, formularios, consola, red, capturas y viewports."
---

# Pruebas en navegador y simulador

## Propósito

Verificar con evidencia de ejecución real que los flujos afectados por el cambio funcionan en la app en marcha, y servir de sesión compartida para las comprobaciones de UX, accesibilidad y SEO.

## Cuándo usarla

- El cambio toca UI, o la alcanza indirectamente (servicio, API, estado global, regla de negocio que cambia lo que se muestra).
- Para ejecutar casos E2E o manuales diseñados a partir de los requisitos.
- Como base de `aitk-ui-review` (UX, accesibilidad y SEO en la misma sesión de navegador).

## Cuándo no usarla

- Cambios sin efecto en ninguna pantalla tras trazar el impacto (solo CI, tooling, docs): SKIPPED con motivo.
- Contra producción o entornos no autorizados: nunca.
- Para medir rendimiento en profundidad: `aitk-performance`.

## Metodología

Mandan los scripts de arranque, entornos, herramientas E2E y datos o usuarios de prueba del proyecto.

1. **Lista de flujos a probar**: a partir del análisis de impacto y de los criterios de aceptación. Prioriza los flujos alcanzados indirectamente, que son los que más se olvidan.
2. **Descubrir cómo arrancar la app**: scripts de package.json, README, `.claude/launch.json`, `.vscode/launch.json`, `project.json`/`angular.json` (target `serve`), `capacitor.config.*`, esquemas de Xcode, `firebase.json` (emuladores). Usa solo entornos locales o de test autorizados y los usuarios de prueba del proyecto (seeds, fixtures).
3. **Aislar la revisión**: si hay que probar otra rama o revisión, crea un worktree temporal (`git worktree add --detach <tmp>/rev <sha>`); nunca cambies la rama activa del usuario ni toques sus cambios sin commitear. Usa un puerto libre distinto al que pueda estar usando el usuario.
4. **Verificar que el build corresponde a lo revisado**: anota SHA (`git rev-parse HEAD`) y ruta del worktree, arranca un build nuevo (no reutilices un servidor ya abierto sin comprobar de qué código sale) y confirma en los logs que compiló sin errores.
5. **Elegir herramienta** en orden de prioridad con [references/tool-discovery.md](references/tool-discovery.md): 1) del proyecto, 2) ya configuradas en la plataforma actual, 3) disponibles globalmente, 4) otras locales autorizadas. No instales MCPs ni extensiones sin autorización.
6. **Navegar como un usuario real**: entra por la ruta habitual, no directamente a la URL interna salvo que sea lo normal. Ejecuta cada flujo: clics, formularios (válidos e inválidos), navegación atrás/adelante, recarga, estados de carga, vacío y error.
7. **Observar en cada paso**: errores y avisos de consola nuevos, peticiones de red relevantes (método, URL, estado, payload clave), y capturas de pantalla como evidencia guardadas fuera del repo (`$TMPDIR/review-<sha>/`).
8. **Viewports** cuando el cambio afecte al layout: móvil (375×812), tablet (768×1024), escritorio (1440×900), o los breakpoints del proyecto.
9. **Reutilizar la sesión** para UX, accesibilidad y SEO si aplican, en lugar de arrancar otra.
10. **Nativo**: iOS/Android con [references/native-simulators.md](references/native-simulators.md).
11. **Limpiar**: detén solo los procesos que arrancaste, elimina worktrees temporales y simuladores que creaste; conserva las capturas que cites en el informe.

## Criterios de validación

- PASS: cada flujo de la lista se ejecutó en el build de la revisión correcta, con el resultado esperado, sin errores de consola ni peticiones fallidas nuevas.
- FAIL: un flujo no produce el resultado esperado, aparece un error de consola o de red introducido, o hay una regresión visible.
- BLOCKED: la app no arranca, faltan credenciales o datos de prueba, no hay herramienta de navegador disponible o autorizada. Indica el error exacto y continúa con las demás dimensiones.
- Nunca describas lo que "se vería" sin haberlo ejecutado.
- Evidencias: SHA y ruta del código servido, comando de arranque y URL o puerto; por flujo, pasos ejecutados, resultado observado y ruta de la captura; errores de consola y peticiones fallidas resumidos, no volcados.

## Herramientas y alternativas

- Navegador: herramientas del proyecto (Playwright/Cypress configurados), herramientas de navegador de la plataforma (navegador integrado, Playwright MCP, Chrome DevTools MCP), `npx playwright` con un script ad hoc ([references/playwright-recipes.md](references/playwright-recipes.md)).
- Nativo: `xcrun simctl`, `xcodebuild`, `adb`, `emulator`.
- Sin herramienta de automatización: BLOCKED para la parte interactiva; no sustituyas la ejecución por lectura de código.

## Limitaciones

- Sin datos de prueba o usuarios con los roles necesarios, algunos flujos quedan BLOCKED.
- Integraciones externas (pagos, push, deep links de terceros) suelen no ser verificables en local.
- Los emuladores no reproducen todo el hardware (cámara, biometría, rendimiento real).

## Referencias

- [references/tool-discovery.md](references/tool-discovery.md): cárgala en el paso 5, para elegir herramienta y decidir BLOCKED.
- [references/playwright-recipes.md](references/playwright-recipes.md): cárgala si usas Playwright por script (consola, red, capturas, viewports).
- [references/native-simulators.md](references/native-simulators.md): cárgala para apps iOS o Android (simuladores y emuladores).
