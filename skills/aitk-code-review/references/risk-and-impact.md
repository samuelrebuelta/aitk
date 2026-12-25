# Riesgo e impacto del cambio

Objetivo: decidir el alcance real de la revisión (qué más puede romperse) y su profundidad (cuánto verificar). Todos los comandos son ejemplos: adapta al proyecto.

## 1. Inventario del diff

```bash
git diff --stat <base>...<head>
git diff --name-status <base>...<head>     # A/M/D/R: los renombrados y borrados rompen imports
git diff <base>...<head> -- '*.json' '*.yml' '*.yaml' '*.toml' '*.lock'   # config y dependencias
```

Agrupa los ficheros por tipo de efecto, no por extensión:

| Tipo | Ejemplos | Por qué importa |
|---|---|---|
| Contrato público | API REST/GraphQL, DTOs, tipos exportados, eventos, esquemas de BD, rutas | Rompe consumidores fuera del diff |
| Estado compartido | stores, servicios singleton, caché, contextos, variables globales | Afecta a pantallas que no se tocaron |
| Regla de negocio | cálculos, validaciones, permisos, feature flags | Cambia comportamiento visible sin tocar la UI |
| Infraestructura | build, CI, dependencias, configuración por entorno, reglas de BD/storage | Afecta a todo el artefacto |
| Presentación | plantillas, estilos, componentes | Impacto visual y de accesibilidad |
| Tests/docs | specs, fixtures, README | Bajo riesgo directo; revisar que no oculten fallos |

## 2. Trazar efectos indirectos

1. **Símbolos cambiados**: extrae funciones, clases, tipos y constantes modificadas o borradas del diff.
2. **Llamadores**: busca cada símbolo en el repo excluyendo el propio fichero.
   ```bash
   rg -n --type-add 'src:*.{ts,tsx,js,jsx,swift,kt,py,go}' -t src '\bnombreSimbolo\b' -g '!**/dist/**'
   ```
3. **Cadena hasta la UI o el consumidor final**: sigue llamador → llamador hasta llegar a una pantalla, endpoint o job. Anota cada pantalla/flujo alcanzado: son candidatos para `aitk-browser-testing`.
4. **Grafo de dependencias** si el proyecto lo tiene (ejemplos):
   - Monorepo Nx: `npx nx show projects --affected --base=<base> --head=<head>`, `npx nx graph --affected`.
   - Otros: workspaces de pnpm/yarn, `go list -deps`, targets de Xcode/SwiftPM, `gradle dependencies`.
5. **Contratos**: si cambia una firma, un campo de respuesta, un nombre de evento o una ruta, busca consumidores también por cadena literal (nombre del campo, URL, clave de traducción, clave de storage).
6. **Configuración y flags**: un valor por defecto o un flag cambiado afecta a todos los entornos que lo leen; busca la clave.
7. **Datos persistidos**: cambios en formato de datos guardados (BD, localStorage, caché, ficheros) requieren migración o compatibilidad con datos antiguos.

Regla: nunca concluyas "no afecta a la UI" porque no haya ficheros de plantilla o estilos en el diff. Concluye solo tras trazar los consumidores.

## 3. Clasificación de riesgo

Toma el nivel más alto que se cumpla.

| Riesgo | Criterios (basta uno) |
|---|---|
| Alto | Toca auth, permisos, pagos, datos personales, migraciones o datos persistidos; cambia un contrato público o estado compartido con muchos consumidores; cambia dependencias mayores, build o configuración de producción; lógica concurrente/asíncrona compleja; sin tests que cubran el área. |
| Medio | Cambia lógica de negocio o un componente reutilizado con consumidores acotados; nueva funcionalidad con tests; cambios de rutas o navegación. |
| Bajo | Cambio local sin consumidores externos, textos, estilos aislados, tests, documentación; o refactor mecánico verificado por compilador y tests existentes. |

## 4. Profundidad según el riesgo

| Riesgo | Verificación mínima |
|---|---|
| Bajo | Revisión del diff + lint/typecheck + tests relacionados. |
| Medio | Lo anterior + tests de los consumidores trazados + prueba en ejecución de los flujos afectados si hay UI. |
| Alto | Lo anterior + casos negativos y límite diseñados de forma independiente desde los requisitos + dimensiones especializadas aplicables (seguridad, `aitk-performance`, `aitk-architecture`). |

## 5. Decidir dimensiones

| Si el impacto alcanza… | Activa |
|---|---|
| Cualquier lógica | Tests funcionales |
| Una pantalla o flujo (directa o indirectamente) | Navegador/app, UX, accesibilidad |
| Páginas indexables, metadatos, rutas públicas, SSR | `aitk-ui-review` (SEO) |
| Entrada de usuario, auth, secretos, dependencias, reglas de acceso | Seguridad, con la checklist de [review-checklist.md](review-checklist.md) |
| Bucles, consultas, bundles, renderizado, assets | `aitk-performance` |
| Límites de módulos, capas, nuevas dependencias entre paquetes | `aitk-architecture` |

Las dimensiones no activadas quedan SKIPPED con el motivo en una línea.
