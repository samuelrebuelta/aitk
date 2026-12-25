# Checklist de revisión de código

Recorre solo los apartados que apliquen al diff. Cada punto es una pregunta que se responde leyendo el código real; si la respuesta es "no estoy seguro", verifica (busca usos, lee la implementación, escribe un test temporal aislado) antes de reportar.

## 1. Corrección y bugs

- ¿El código hace lo que dice la intención del cambio (PR, issue, criterios)?
- Condiciones invertidas, off-by-one, comparaciones con `==` frente a `===`, igualdad de objetos por referencia.
- Valores nulos/undefined/opcionales: ¿se accede a propiedades sin comprobar? ¿`!` o force unwrap injustificados?
- Conversión de tipos, zonas horarias, redondeo de decimales/moneda, localización de números y fechas.
- Ramas nuevas en `switch`/enums: ¿se cubren todos los casos? ¿hay `default` que oculte casos nuevos?
- Valores por defecto cambiados que alteran el comportamiento de llamadores existentes.

## 2. Casos límite

- Colecciones vacías, un elemento, muchos elementos (paginación, límites).
- Cadenas vacías, espacios, caracteres especiales, textos largos, RTL si el proyecto lo soporta.
- Primer uso (sin datos persistidos) y datos antiguos persistidos con formato previo.
- Usuario sin permisos, sesión caducada, offline.

## 3. Manejo de errores

- ¿Se capturan errores en llamadas de red, IO y parsing? ¿Se propagan o se tragan en silencio?
- ¿El usuario ve un estado de error útil y puede recuperarse (reintentar, volver)?
- ¿Los `catch` registran lo suficiente sin filtrar datos sensibles?
- ¿Promesas sin `await`/sin `catch`? ¿`async` en callbacks que no esperan promesas (forEach, listeners)?

## 4. Estado, concurrencia y recursos

- Condiciones de carrera: respuestas que llegan fuera de orden, doble clic/doble envío, peticiones no canceladas al cambiar de vista.
- Mutación de estado compartido o de entradas (props, parámetros) en lugar de copias.
- Suscripciones, listeners, timers, observers, sockets: ¿se liberan al destruir el componente/objeto? Busca el patrón de limpieza del proyecto.
- Ciclos de retención en código nativo (closures que capturan `self` fuerte).
- Estado derivado duplicado que puede desincronizarse.

## 5. Contratos y compatibilidad

- Cambios de firma, tipos exportados, respuestas de API, eventos, rutas: ¿se actualizaron todos los consumidores?
- Compatibilidad hacia atrás con clientes desplegados (apps móviles en versiones antiguas, caché, datos guardados).
- Versiones mínimas de plataforma, navegador o runtime soportadas por el proyecto.
- Dependencias nuevas: ¿necesarias?, ¿licencia y mantenimiento razonables?, ¿duplican algo existente?.

## 6. Tipado

- `any`, casts forzados, `@ts-ignore`, `as unknown as`, supresiones de lint: ¿justificados o esconden un error?
- Tipos demasiado amplios que pierden información (string en lugar de unión de literales).
- Tipos opcionales que en realidad siempre llegan (o al revés).

## 7. Convenciones y mantenibilidad

- ¿Sigue la estructura de carpetas, nombres, patrones de estado y de inyección del proyecto?
- Duplicación: ¿ya existe una utilidad, componente o servicio que haga esto? Búscalo antes de señalarlo.
- Código muerto: imports, variables, ramas o ficheros que el cambio deja sin uso.
- SOLID cuando aplique: responsabilidades mezcladas en una función/clase nueva, dependencias concretas donde el proyecto usa abstracciones. No lo exijas en código trivial.
- Complejidad: funciones nuevas muy largas o con anidamiento profundo que el proyecto suele dividir.
- Logs de depuración, TODOs nuevos sin issue, código comentado.
- Límites entre módulos y capas: si hay dudas de diseño de mayor alcance, deriva a `aitk-architecture`.

## 8. Tests

- ¿Hay tests para el comportamiento nuevo o cambiado, incluidos errores y casos límite?
- ¿Los tests verifican comportamiento observable o solo detalles de implementación (mocks de todo)?
- ¿Algún test fallaría si se revierte el cambio? Si no, no protege nada.
- Tests desactivados (`skip`, `xit`, `only`), aserciones eliminadas o snapshots regenerados sin revisar.
- Fixtures y mocks coherentes con el contrato real.
- Suficiencia según el riesgo (ver `risk-and-impact.md`).

## 9. Señales en otras dimensiones

No profundices aquí; anota y activa la skill correspondiente:

- Entrada no validada, secretos, permisos, HTML inyectado → revísalo como riesgo alto con evidencia (entrada, flujo y salida).
- Bucles anidados sobre datos grandes, consultas N+1, renders innecesarios, assets pesados → `aitk-performance`.
- Metadatos, títulos, rutas públicas, SSR → `aitk-ui-review` (SEO).
- Elementos interactivos sin semántica, imágenes sin texto alternativo → `aitk-ui-review` (accesibilidad).

## 10. Antes de reportar

- ¿Lo he verificado en el código real, no solo en el diff?
- ¿Es introducido por el cambio o preexistente?
- ¿Es un defecto o una preferencia personal? Las preferencias no se reportan.
- ¿La solución recomendada respeta los patrones del proyecto?
