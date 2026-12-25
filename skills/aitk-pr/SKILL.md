---
name: aitk-pr
description: "Cuando piden preparar, describir o dejar lista una PR, o al terminar una rama con commits wip:. Junta los commits en otros con sentido según la convención del repo, comprueba que tests y lint pasan y redacta la descripción (qué, por qué, cómo probar, riesgos, capturas). No hace push ni abre la PR sin autorización."
---

# Preparar y describir una PR

## Propósito

Dejar una rama lista para revisión: historia de commits legible, comprobaciones en verde y una descripción que permita a quien revisa entender qué cambia, por qué y cómo probarlo sin leer la conversación.

## Cuándo usarla

- El usuario pide preparar, describir o dejar lista una PR.
- Una rama terminada tiene commits `wip:` (p. ej. de `aitk-brain`) que hay que juntar.
- Hay que redactar o actualizar la descripción de una PR existente.

## Cuándo no usarla

- Revisar el código de la PR: `aitk-code-review`.
- Publicar, abrir o fusionar la PR sin que el usuario lo haya pedido de forma explícita.

## Metodología

1. **Convenciones del repo**: CONTRIBUTING, AGENTS.md, plantilla de PR (`.github/pull_request_template.md`, `.github/PULL_REQUEST_TEMPLATE/`, `docs/`), formato de commits (Conventional Commits, prefijos, idioma) leyendo `git log --oneline -20` de la rama base, y rama base real (`git merge-base`).
2. **Estado de la rama**: `git status` limpio o con cambios identificados, `git log --oneline <base>..HEAD` y `git diff --stat <base>...HEAD`. Comprueba si la rama ya está publicada (`git status -sb`, `git branch -r --contains HEAD`).
3. **Juntar commits**:
   - Agrupa los `wip:` en commits con sentido (uno por cambio lógico), con mensajes en la convención del repo.
   - Rama solo local: puedes reescribirla (`git reset --soft <base>` y commits nuevos, o rebase no interactivo con `--autosquash` si hay `fixup!`). Guarda antes una referencia de seguridad (`git branch backup/<rama>`).
   - Rama ya publicada: no reescribas su historia sin autorización explícita (implica `push --force`); propón el plan y espera.
4. **Comprobaciones**: ejecuta lint, typecheck, tests y build relevantes del proyecto. Si algo falla, corrígelo o detente y repórtalo; no describas como lista una PR en rojo.
5. **Descripción**, siguiendo la plantilla del proyecto si existe; si no:
   - **Qué**: el cambio en dos o tres frases y la lista de cambios relevantes.
   - **Por qué**: problema o issue que resuelve (enlázala).
   - **Cómo probar**: pasos y comandos reproducibles.
   - **Riesgos**: compatibilidad, migraciones, flags, despliegue y cómo revertir.
   - **Capturas** antes/después si cambia la UI (`aitk-browser-testing`).
   - Título en la convención del repo (mismo formato que los commits si no hay otra regla).
   - Sin secretos, rutas personales, datos reales ni detalles internos que no deban salir del equipo.
6. **Entrega**: muestra la historia final, el resultado de las comprobaciones y la descripción lista para pegar. Push, apertura de la PR (`gh pr create`) o edición de una existente solo si el usuario lo autoriza explícitamente en esta conversación.

Reglas:

- Nunca `push`, `push --force`, `gh pr create`, `gh pr edit` ni `gh pr merge` sin autorización explícita para esa acción.
- No cambies la rama activa ni toques cambios sin commitear del usuario: si hace falta, usa un worktree temporal.
- Tras reescribir historia local, conserva la rama `backup/<rama>` hasta que el usuario confirme; después bórrala.

## Criterios de validación

- Ningún commit `wip:` ni `fixup!` en la historia final; cada mensaje sigue la convención del repo.
- `git diff <backup> HEAD` vacío tras juntar commits: el contenido no cambió, solo la historia.
- Lint, tests y build relevantes ejecutados en el HEAD final, con comando y resultado.
- La descripción cubre qué, por qué, cómo probar y riesgos (o la plantilla del proyecto completa) y no promete comprobaciones no ejecutadas.
- No hubo push, apertura de PR ni reescritura de historia publicada sin autorización explícita.

## Limitaciones

- Sin acceso a la CI no se puede garantizar que pase en remoto: indica qué se ejecutó en local.
- Sin plantilla ni convención de commits, se usa el formato por defecto de esta skill: dilo.
- Juntar commits pierde granularidad útil si los cambios no eran equivalentes: en la duda, conserva commits separados.
- Si el diff mezcla cambios ajenos al objetivo, propón separarlos en otra rama o PR en vez de describirlos juntos.
