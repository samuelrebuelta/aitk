# Comparación visual

Objetivo: capturas comparables (base frente a head, o diseño frente a implementación) para distinguir cambios intencionados de regresiones. Comandos de ejemplo: adapta al proyecto.

## 1. Preparar las dos revisiones

```bash
TMP=$(mktemp -d)
git worktree add --detach "$TMP/base" <sha-base>     # nunca cambies la rama del usuario
# head: el directorio actual si es la revisión revisada, o otro worktree con <sha-head>
```

- Instala dependencias y arranca cada revisión en un puerto distinto (p. ej. base en 4301, head en 4302).
- Verifica en los logs que cada servidor compiló su propio código (ruta del worktree y SHA).
- Si arrancar la base es demasiado costoso o falla, compara con capturas previas (PR, issue, Storybook publicado) o márcalo como limitación; no inventes el aspecto anterior.

## 2. Hacer las capturas comparables

Mantén idénticos entre base y head:

- Viewport y escala de dispositivo.
- Datos: mismo usuario de prueba, mismos fixtures o respuestas mockeadas (`page.route`) para evitar diferencias por datos.
- Estado: misma ruta, mismo scroll, mismos elementos abiertos.
- Tiempo y aleatoriedad: fija la hora si se muestra (`page.clock` en Playwright, `simctl status_bar override` en iOS), desactiva animaciones si el proyecto lo permite (`reducedMotion: 'reduce'`) y espera a que termine la carga (`networkidle`, desaparición del skeleton).
- Fuentes cargadas antes de capturar (`await page.evaluate(() => document.fonts.ready)`).

Nombra las capturas de forma emparejada: `<pantalla>-<estado>-<viewport>-base.png` / `...-head.png`.

## 3. Comparar

Orden recomendado:

1. **Lado a lado**: abre ambas imágenes y recorre de arriba abajo: layout, espaciado, tipografía, color, iconos, textos.
2. **Diff de píxeles** (opcional, solo si ayuda y la herramienta ya está disponible):
   - Si el proyecto tiene tests visuales (`toHaveScreenshot` de Playwright, Chromatic, Percy, snapshot tests nativos), úsalos y su umbral.
   - ImageMagick, si está instalado: `compare -metric AE -fuzz 2% base.png head.png diff.png` (el número es la cantidad de píxeles distintos; `diff.png` marca las zonas).
3. **Clasificar cada diferencia**:

| Diferencia | ¿Explicada por la intención del cambio? | Resultado |
|---|---|---|
| En la zona que el cambio pretende modificar | Sí | Comprobar que coincide con el diseño o el design system |
| En la zona del cambio, pero distinta del diseño | No | Defecto objetivo |
| En otra zona o pantalla | No | Regresión candidata: busca la causa (estilo global, componente compartido, datos) |
| Ruido de renderizado (antialiasing, subpíxel) | — | Ignorar |

## 4. Diseño frente a implementación

1. Obtén el frame del diseño enlazado en la issue o PR (MCP/API de Figma si están configurados y autorizados; si no, la imagen o enlace aportado por el usuario).
2. Captura la implementación al mismo ancho que el frame.
3. Compara medidas clave con las herramientas de inspección del navegador (`getBoundingClientRect`, estilos computados) frente a las del diseño: espaciados, tamaños de fuente, colores, radios.
4. Tolera diferencias explicadas por el design system (si el diseño usa 15 px y el token del sistema es 16 px, manda el sistema salvo indicación del proyecto) y anótalas como observación, no como defecto.
5. Si el diseño no cubre un estado (vacío, error, móvil), no lo inventes: evalúa ese estado solo frente al design system y la consistencia con la app.

## 5. Inspección puntual de estilos

```js
// En la herramienta de navegador o en un script de Playwright
const el = page.getByRole('button', { name: /guardar/i });
await el.evaluate(n => { const s = getComputedStyle(n); return { font: s.font, color: s.color, bg: s.backgroundColor, padding: s.padding, radius: s.borderRadius }; });
```

Útil para confirmar si un valor sale de un token o es un valor suelto, y para dar archivo:línea en el hallazgo.

## 6. Evidencia en el informe

- Pares de capturas (rutas) y, si existe, la imagen de diff.
- Para cada regresión: zona afectada, causa probable (fichero:línea) y por qué no se explica por la intención del cambio.

## 7. Limpieza

Detén los servidores que arrancaste, elimina los worktrees temporales (`git worktree remove --force "$TMP/base" && git worktree prune`; `--force` solo porque lo creó la tarea y contiene dependencias instaladas) y conserva solo las capturas citadas en el informe.
