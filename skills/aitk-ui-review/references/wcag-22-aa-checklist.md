# WCAG 2.2 AA: criterios más afectados por cambios de código

Selección práctica, no la lista completa. Nivel entre paréntesis. Cita el número solo si el fallo encaja claramente; si dudas entre varios, describe la barrera sin número. En WCAG 2.2, 4.1.1 Parsing está obsoleto: no lo cites.

## Guía rápida por tipo de cambio

| Si el cambio toca… | Revisa sobre todo |
|---|---|
| Botones, enlaces, iconos | 1.1.1, 2.1.1, 2.4.4, 2.4.7, 2.5.3, 2.5.8, 4.1.2 |
| Formularios | 1.3.1, 1.3.5, 3.3.1, 3.3.2, 3.3.3, 3.3.7, 4.1.2, 4.1.3 |
| Modales, menús, popovers, tooltips | 2.1.1, 2.1.2, 2.4.3, 2.4.11, 1.4.13, 4.1.2 |
| Colores, temas, estilos | 1.4.1, 1.4.3, 1.4.11, 2.4.7 |
| Layout, responsive, CSS de texto | 1.3.2, 1.4.4, 1.4.10, 1.4.12, 2.4.11 |
| Contenido dinámico, notificaciones, carga | 4.1.3, 2.2.2, 3.2.1, 3.2.2 |
| Rutas, páginas nuevas, SPA | 2.4.1, 2.4.2, 3.1.1, 2.4.3 (foco tras navegar) |
| Login, verificación, captchas | 3.3.8, 1.3.5 |
| Arrastrar, gestos, sliders | 2.5.7, 2.1.1 |
| Ayuda, contacto, chat | 3.2.6 |

## Perceptible

| Criterio | Cómo probar | Fallo típico |
|---|---|---|
| 1.1.1 Contenido no textual (A) | axe; revisar `alt`, iconos con nombre accesible | Botón solo icono sin nombre; imagen decorativa con `alt` redundante; imagen informativa sin `alt` |
| 1.3.1 Información y relaciones (A) | Árbol de accesibilidad; estructura de encabezados, listas, tablas, etiquetas | Títulos visuales sin `h*`; `label` no asociado; tablas de datos sin cabeceras |
| 1.3.2 Secuencia significativa (A) | Leer el DOM/árbol en orden; lector de pantalla | Orden visual reordenado con CSS (`order`, `absolute`) distinto del orden de lectura |
| 1.3.4 Orientación (AA) | Girar dispositivo o viewport | Bloqueo a vertical sin necesidad esencial |
| 1.3.5 Identificar el propósito de la entrada (AA) | Revisar `autocomplete` en campos de datos personales | Email, nombre, teléfono, dirección sin `autocomplete` adecuado |
| 1.4.1 Uso del color (A) | Ver en escala de grises | Error o enlace indicado solo por color |
| 1.4.3 Contraste mínimo (AA) | axe; medir con herramienta de contraste | Texto < 4.5:1 (texto grande, ≥ 24 px o ≥ 18,66 px en negrita: < 3:1); placeholder usado como etiqueta con poco contraste |
| 1.4.4 Cambio de tamaño del texto (AA) | Zoom del navegador al 200 % | Texto cortado o solapado; contenedores de alto fijo |
| 1.4.10 Reflow (AA) | Viewport de 320 px de ancho (equivale a 1280 px al 400 %) | Scroll horizontal en contenido de texto; contenido inaccesible |
| 1.4.11 Contraste de elementos no textuales (AA) | Medir bordes de inputs, iconos, indicadores de foco y estado | Borde de input o checkbox < 3:1 frente al fondo |
| 1.4.12 Espaciado del texto (AA) | Inyectar CSS de espaciado (ver manual-testing.md) | Texto recortado al aumentar interlineado o espaciado |
| 1.4.13 Contenido con hover o foco (AA) | Tooltip/popover: ¿se puede descartar (Esc), mover el puntero sobre él, persiste? | Tooltip que desaparece al moverse hacia él o que no se cierra con Esc |

## Operable

| Criterio | Cómo probar | Fallo típico |
|---|---|---|
| 2.1.1 Teclado (A) | Recorrer con Tab/Shift+Tab, Enter, Espacio, flechas | `div` con `click` sin `tabindex`/teclas; acciones solo con hover o gesto |
| 2.1.2 Sin trampa de teclado (A) | Entrar y salir de cada componente con teclado | Foco atrapado en un iframe, editor o widget sin salida |
| 2.2.2 Poner en pausa, detener, ocultar (A) | Carruseles, animaciones > 5 s, contenido que se actualiza | Carrusel automático sin pausa |
| 2.4.1 Evitar bloques (A) | Enlace "saltar al contenido" o landmarks | Navegación repetida sin forma de saltarla |
| 2.4.2 Titulado de páginas (A) | `document.title` tras cada navegación SPA | Título que no cambia entre rutas |
| 2.4.3 Orden del foco (A) | Tab por la vista; abrir/cerrar modales; navegar entre rutas | Foco que salta a zonas inesperadas; no vuelve al disparador al cerrar un modal |
| 2.4.4 Propósito de los enlaces (A) | Leer el nombre accesible del enlace con su contexto | Varios "Ver más" indistinguibles sin contexto |
| 2.4.6 Encabezados y etiquetas (AA) | Revisar textos de encabezados y etiquetas | Etiquetas genéricas o que no describen el campo |
| 2.4.7 Foco visible (AA) | Tab y captura | `outline: none` sin alternativa |
| 2.4.11 Foco no oculto (mínimo) (AA) | Tab con cabeceras/pies fijos, banners de cookies | Elemento enfocado totalmente tapado por un elemento fijo |
| 2.5.3 Etiqueta en el nombre (A) | Comparar texto visible con nombre accesible | `aria-label` que no contiene el texto visible del botón |
| 2.5.7 Movimientos de arrastre (AA) | Buscar alternativa de un solo puntero | Reordenar o deslizar solo arrastrando |
| 2.5.8 Tamaño del objetivo (mínimo) (AA) | Medir objetivos: ≥ 24×24 px CSS o espaciado equivalente (con excepciones: en línea, nativo del navegador, esencial) | Iconos de 16 px pegados entre sí |

## Comprensible

| Criterio | Cómo probar | Fallo típico |
|---|---|---|
| 3.1.1 Idioma de la página (A) | `<html lang>` correcto | `lang` ausente o incorrecto |
| 3.2.1 Al recibir el foco (A) / 3.2.2 Al introducir datos (A) | Enfocar y cambiar controles | Cambio de contexto (navegación, envío) al enfocar o al cambiar un select sin aviso |
| 3.2.6 Ayuda consistente (A) | Comparar posición de ayuda/contacto entre páginas | Mecanismo de ayuda en distinto orden relativo según la página |
| 3.3.1 Identificación de errores (A) | Enviar el formulario con errores | Error solo con borde rojo, sin texto |
| 3.3.2 Etiquetas o instrucciones (A) | Revisar campos y formatos esperados | Placeholder como única etiqueta; formato no indicado |
| 3.3.3 Sugerencias ante errores (AA) | Mensajes de validación | "Valor inválido" sin indicar cómo corregirlo |
| 3.3.7 Entrada redundante (A) | Flujos de varios pasos | Pedir de nuevo datos ya introducidos en el mismo proceso sin autocompletar ni permitir seleccionarlos |
| 3.3.8 Autenticación accesible (mínimo) (AA) | Login, códigos | Bloquear pegar en contraseña o código; prueba cognitiva sin alternativa |

## Robusto

| Criterio | Cómo probar | Fallo típico |
|---|---|---|
| 4.1.2 Nombre, función, valor (A) | Árbol de accesibilidad; lector de pantalla | Componente personalizado sin rol, sin `aria-expanded`/`aria-selected`/`aria-checked` actualizado |
| 4.1.3 Mensajes de estado (AA) | Lector de pantalla o inspección de regiones vivas | "Guardado", resultados de búsqueda o errores asíncronos sin `role="status"`/`alert` ni `aria-live` |

## Fuera de AA pero relevante

- 2.3.3 Animación desde interacciones es AAA: respetar `prefers-reduced-motion` es buena práctica; repórtalo como mejora salvo que el proyecto exija AAA o la animación cause un fallo de 2.2.2 o 2.3.1 (destellos).
- 2.5.5 Tamaño del objetivo (mejorado, 44×44) es AAA; las guías nativas (Apple 44 pt, Material 48 dp) aplican si el proyecto las sigue.

## Gravedad orientativa

- high: impide completar una tarea a usuarios de teclado o lector de pantalla (control inaccesible, trampa, foco perdido, sin nombre en acción principal).
- medium: dificulta la tarea (contraste insuficiente en texto relevante, error no anunciado, orden de foco confuso).
- low: molestia con alternativa clara (enlace redundante, encabezado de nivel incorrecto sin pérdida de estructura).
- critical: solo si bloquea un flujo esencial (pago, registro, acceso) para un colectivo completo.
