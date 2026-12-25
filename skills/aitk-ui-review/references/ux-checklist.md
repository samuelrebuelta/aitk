# Checklist de UX y visual

Aplica solo a las pantallas y estados afectados. Cada punto se comprueba sobre la app en ejecución y se contrasta con una fuente de verdad (design system, diseño, base, guía de plataforma). Si no hay fuente de verdad para un punto, solo cuenta como defecto si es objetivamente roto (solapado, cortado, ilegible, inconsistente con un componente equivalente de la app).

## 1. Design system

- ¿Usa los componentes del design system en lugar de recrearlos? Busca en el diff estilos ad hoc que dupliquen un componente existente.
- ¿Colores, espaciados, radios, sombras y tipografías salen de tokens/variables del proyecto y no de valores sueltos (`#3a3a3a`, `13px`)?
- ¿Variantes y tamaños de componentes coinciden con los permitidos?

## 2. Espaciado y alineación

- Márgenes y paddings coherentes con la escala del proyecto y con pantallas equivalentes.
- Elementos alineados a la misma rejilla; bordes izquierdos y líneas base consistentes.
- Separación entre grupos mayor que dentro del grupo (proximidad).

## 3. Tipografía

- Estilos de texto del sistema (títulos, cuerpo, etiquetas), sin tamaños o pesos sueltos.
- Textos largos: truncado con elipsis o ajuste de línea intencionado, nunca cortado ni desbordado.
- Traducciones más largas (alemán, francés) y cifras grandes no rompen el layout si el proyecto es multidioma.

## 4. Color y jerarquía

- Una acción principal clara por vista; acciones secundarias y destructivas diferenciadas según el sistema.
- Estados semánticos (error, aviso, éxito, info) con los colores del sistema.
- El contraste se evalúa en la dimensión de accesibilidad; aquí solo la coherencia visual.

## 5. Layout y responsive

- Sin solapamientos, scroll horizontal no intencionado ni contenido fuera de pantalla en móvil, tablet y escritorio.
- Los breakpoints del proyecto cambian el layout como en el diseño o en pantallas equivalentes.
- Imágenes con proporción correcta, sin deformarse ni pixelarse; placeholders mientras cargan.
- Zonas seguras en móvil (notch, barra de inicio) y teclado en pantalla que no tape campos activos.

## 6. Estados

| Estado | Qué comprobar |
|---|---|
| Carga | Indicador o skeleton coherente con el sistema; sin saltos bruscos de layout al llegar datos |
| Vacío | Mensaje explicativo y, si procede, acción para salir del vacío; no una pantalla en blanco |
| Error | Mensaje comprensible, sin detalles técnicos crudos, con acción de recuperación (reintentar, volver) |
| Parcial | Algunos datos fallan y otros no: la vista sigue siendo usable |
| Éxito | Confirmación visible de la acción (toast, cambio de estado, navegación) |
| Deshabilitado | Visualmente distinguible y con motivo comprensible si no es obvio |

## 7. Interacción y feedback

- Toda acción produce respuesta visible en menos de ~100 ms (estado pulsado, spinner, deshabilitado durante el envío).
- Estados hover, foco, pulsado y seleccionado definidos y coherentes.
- Prevención de doble envío; confirmación para acciones destructivas según el patrón del proyecto.
- Formularios: validación en el momento que usa el proyecto, mensajes junto al campo, conservación de lo escrito tras un error.
- Animaciones con propósito y duración coherente con el sistema (movimiento reducido: dimensión de accesibilidad).

## 8. Navegación y consistencia

- El usuario sabe dónde está (título, breadcrumb, pestaña activa) y puede volver atrás sin perder datos inesperadamente.
- Atrás del navegador o gesto de retroceso nativo funciona como espera el usuario.
- Mismos patrones para las mismas acciones en toda la app (iconos, posiciones de botones, terminología).
- Textos: tono y terminología coherentes con el resto de la app; sin claves de traducción sin resolver ni textos de prueba.

## 9. Modo oscuro (si el proyecto lo soporta)

- Sin colores fijos que desaparezcan o queden ilegibles; imágenes e iconos adaptados.
- Superficies y elevaciones según el sistema.

## 10. Apps nativas

- iOS: patrones de Apple Human Interface Guidelines (navegación, hojas, gestos de retroceso, tamaños de controles, SF Symbols si el proyecto los usa).
- Android: Material Design (top app bar, back del sistema, ripple, FAB, snackbar) según la versión que use el proyecto.
- Apps híbridas: componentes con aspecto adaptado a la plataforma si el framework y el proyecto lo hacen así.
- Orientación horizontal y tamaños de iPad/tablet si la app los soporta.

## 11. Regresiones visuales

- Toda diferencia frente a la base en pantallas no relacionadas con la intención del cambio es sospechosa: suele venir de estilos globales, componentes compartidos o datos cambiados.
- Revisa al menos una pantalla vecina que use el mismo componente o estilo modificado.

## Clasificación rápida

- Defecto objetivo: incumple fuente de verdad, regresión, roto, inconsistente con equivalente. Se reporta con gravedad.
- Oportunidad de mejora: no incumple nada; se reporta aparte, breve y como no bloqueante, o se omite.
