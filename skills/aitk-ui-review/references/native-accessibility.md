# Accesibilidad en apps nativas e híbridas

Usa el simulador o emulador preparado con `aitk-browser-testing/references/native-simulators.md`. Comandos de ejemplo: adapta al proyecto. Las apps híbridas (WebView: Capacitor, Cordova…) se revisan con las pruebas web sobre el contenido web y con estas pruebas sobre la app empaquetada.

## iOS

### Análisis estático

- SwiftUI: `.accessibilityLabel`, `.accessibilityHint`, `.accessibilityValue`, `.accessibilityAddTraits(.isButton/.isHeader)`, `.accessibilityElement(children: .combine)`, `.accessibilityHidden(true)` en decorativos, `.accessibilityAction` para gestos personalizados.
- UIKit: `isAccessibilityElement`, `accessibilityLabel`, `accessibilityTraits`, `accessibilityElements` para orden, `accessibilityCustomActions`.
- Busca en el diff: imágenes o botones solo icono sin etiqueta, gestos (`onTapGesture`, swipe, long press) sin acción accesible equivalente, tamaños de fuente fijos (`.font(.system(size:))`) en lugar de estilos de texto dinámicos, frames de alto fijo con texto.

### Automático

- Accessibility Inspector (Xcode > Open Developer Tool > Accessibility Inspector): apúntalo al simulador y ejecuta "Run Audit" en las pantallas afectadas; revisa etiquetas, contraste, tamaño de objetivos y Dynamic Type.
- XCUITest (iOS 17+): `try app.performAccessibilityAudit()` en un test de UI del proyecto o en uno temporal aislado.
  ```bash
  xcodebuild test -scheme <Scheme> -destination 'platform=iOS Simulator,id=<udid>' -only-testing:<UITests>/<Clase>/<testAudit>
  ```

### Manual

- **VoiceOver**: en el simulador no hay VoiceOver completo; usa Accessibility Inspector para recorrer elementos (orden, etiqueta, traits, valor). Si hay dispositivo físico disponible y autorizado, prueba con VoiceOver real; si no, marca la prueba con lector como no verificada.
- **Orden de lectura**: recorre con el inspector los elementos de la pantalla; debe seguir el orden visual lógico, con elementos relacionados agrupados.
- **Dynamic Type**:
  ```bash
  xcrun simctl ui <udid> content_size accessibility-extra-extra-extra-large
  xcrun simctl io <udid> screenshot "$OUT/ios-dyn-type-max.png"
  xcrun simctl ui <udid> content_size large     # restaurar valor por defecto
  ```
  El texto crece, no se corta ni se solapa; los layouts se reorganizan (p. ej. de horizontal a vertical) si hace falta.
- **Contraste y apariencia**: `xcrun simctl ui <udid> appearance dark`; revisa "Aumentar contraste" y "Reducir movimiento" en Ajustes > Accesibilidad del simulador si el cambio afecta a colores o animaciones.
- **Tamaño de objetivos**: mínimo recomendado por Apple HIG de 44×44 pt.

## Android

### Análisis estático

- Views: `contentDescription` (nulo en decorativos con `importantForAccessibility="no"`), `labelFor`, `android:hint` no como única etiqueta, `accessibilityHeading`, `ViewCompat.addAccessibilityAction`.
- Compose: `Modifier.semantics { contentDescription = ...; heading(); role = Role.Button }`, `clearAndSetSemantics`, `mergeDescendants = true`, `Modifier.clickable(onClickLabel = ...)`.
- Busca: iconos sin descripción, tamaños de texto en `dp` en lugar de `sp`, alturas fijas con texto, gestos sin alternativa.

### Automático

- Accessibility Scanner (app de Google) en el emulador si está instalada; captura sus resultados.
- Tests del proyecto: `AccessibilityChecks.enable()` de Espresso o comprobaciones de semántica en tests de Compose.
- Volcado de jerarquía para revisar descripciones:
  ```bash
  adb shell uiautomator dump /sdcard/ui.xml && adb pull /sdcard/ui.xml "$OUT/" && grep -o 'content-desc="[^"]*"' "$OUT/ui.xml" | sort | uniq -c
  ```

### Manual

- **TalkBack** (si está instalado en la imagen del emulador o hay dispositivo autorizado): recorre con gestos o teclado y anota anuncios. Si no está disponible, revisa la jerarquía volcada y marca la prueba con lector como no verificada. Restaura el estado al terminar.
- **Escala de fuente**:
  ```bash
  adb shell settings put system font_scale 2.0
  adb exec-out screencap -p > "$OUT/android-font-2x.png"
  adb shell settings put system font_scale 1.0   # restaurar
  ```
- **Tamaño de objetivos**: mínimo recomendado por Material de 48×48 dp.
- **Navegación con teclado o switch**: si la app soporta teclado físico (tablets, ChromeOS), Tab y flechas recorren los controles con foco visible.

## Comprobaciones comunes (iOS y Android)

| Comprobación | Fallo típico |
|---|---|
| Etiqueta accesible en controles e imágenes informativas | Botón de icono anunciado como "botón" o con el nombre del recurso |
| Rol/trait correcto | Celda pulsable no anunciada como botón; título no marcado como encabezado |
| Estado anunciado | Interruptor o pestaña seleccionada sin estado |
| Orden de lectura lógico | Elementos superpuestos leídos en orden de código, no visual |
| Agrupación | Tarjeta de producto leída en 6 fragmentos sueltos |
| Acciones personalizadas | Deslizar para borrar sin acción accesible equivalente |
| Texto escalable | Texto cortado o solapado con fuente grande |
| Anuncios de cambios | Error o confirmación que aparece sin anunciarse |
| Modales y hojas | El lector sigue leyendo el contenido de detrás |

## Evidencias

Capturas con fuente grande, resultados del inspector o del escáner, jerarquía volcada y lista de pruebas no verificadas (lector real, dispositivo físico). Restaura siempre los ajustes de accesibilidad que cambies en simuladores que no creaste tú.
