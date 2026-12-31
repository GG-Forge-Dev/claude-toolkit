---
name: verificar
description: Use al escribir o arreglar tests, al convertir una corrección del usuario en una comprobación automática, al cerrar un corte antes de darlo por terminado y al limpiar lo que dejó el trabajo. El usuario no lee el código, así que lo que vale es la evidencia - tests que intentan romper, una regla de linter por cada error corregido, capturas o vídeo de la pantalla y scripts de verificación que se reutilizan.
---

# Verificar

Idea central de la charla de Lauren Tan (SpaceX, «All Code Is Slop (Except Mine)»): la confianza en el trabajo de la IA no sale de leer el código, sale de **lo determinista** (tipos, linter, tests) y de **la evidencia** (lo que se ve al correrlo). Las reglas escritas son la capa más débil: la IA las salta o las usa para justificarse.

## 1. Cada corrección, una comprobación

Cuando el usuario corrige un error o aparece un bug:
1. Arréglalo.
2. Haz que no pueda volver en silencio, por este orden de preferencia:
   - **Un tipo o una API** que no deje hacerlo mal (p. ej. una función `crearPedido` que exige el id de la mesa, en vez de un objeto suelto).
   - **Una regla del linter** con un mensaje que diga cómo arreglarlo de raíz: `noRestrictedImports`/`noRestrictedGlobals` en Biome (ejemplos en `interfaz/montaje.md`, 4b), `depguard` o `forbidigo` en golangci-lint, `banned-api` en ruff.
   - **Un test** que falle con el error y pase con el arreglo (confírmalo en rojo primero).
3. Si la regla nueva encuentra casos viejos, límpialos en el mismo PR; si son muchos, deja la regla con una lista de excepciones y un PR aparte para vaciarla.
4. Solo si nada de eso es posible, una línea en las reglas del toolkit, corta y sin anécdota.

## 2. Tests que de verdad prueban

- **Los tests no se tocan para que pasen.** Nunca cambies, saltes ni borres un test para ponerlo en verde: si el test está mal, dilo.
- **El valor esperado sale del requisito**, nunca de la misma lógica que el código que prueba. Prueba el comportamiento por la interfaz pública. Los datos de entrada se escriben sin dejar duda (`String.raw`, o `'\\n'` para una barra y una n) y nunca con la misma expresión que el código. Si un test pasa antes del arreglo, no prueba el caso. Caso real (bot-gh-inspector, 2026-11-20): `replaceAll('\n', '\n')` no hacía nada, y su test, escrito igual, pasaba.
- **Tests que intentan romper, no solo confirmar.** Si la IA escribe el código y sus tests, comparten los mismos puntos ciegos. En lógica pura con una regla clara (analizar o normalizar texto, tapar secretos, dinero, fechas, permisos), además de los ejemplos va **un test de propiedad**: la regla escrita una vez y probada con cientos de entradas generadas (Hypothesis, fast-check, `rapid`, proptest; ver `pareja`). Corre con los tests normales, sin gastar IA.

## 3. Evidencia al cerrar

Al terminar un corte, córrelo de verdad y deja la prueba a mano, en una línea que diga qué corriste. Solo lo que toca el cambio; la batería completa se pregunta antes y se dice si sigue pendiente:
- **Lógica y API:** la salida de los tests, o la respuesta del endpoint.
- **Pantallas:** captura en móvil y escritorio con Playwright CLI; si es un flujo de varios pasos, un vídeo corto (`video-start` … `video-stop`, con `video-show-actions`). Ver la skill `interfaz`.
- **Si un producto se verifica a menudo**, su forma de arrancarlo y recorrerlo va en un script del repo (`scripts/verificar.*`: levantar la app con datos de prueba, abrir las pantallas del `docs/mapa.md`, sacar capturas y cerrar) que se reutiliza en vez de improvisar los pasos cada vez. Gasta muchos menos tokens que explorar la app con el navegador, y el script se puede probar.
- En los caminos críticos (pagos, webhooks, colas, login), logs estructurados con ids y sin secretos, para ver en Sentry u Observability qué pasó en producción.

## 4. Limpiar los restos

Worktrees, carpetas de ramas ya unidas, builds, temporales y copias que ya no sirven se borran sin pedir permiso y se cuentan en una línea. Antes, comprueba que no se pierde nada (`git status --porcelain` vacío, rama unida o ya en main, sin commits sin subir); si hay trabajo a medias, no se borra y se avisa. En Windows, si `git worktree remove` o PowerShell fallan con rutas largas o enlaces de pnpm, sal de la carpeta y usa `rm -rf` de Git Bash, y luego `git worktree prune`.

**El disco se llena solo.** Caso real (2026-12-29): a Stiven le quedaban 98 GB de 930. Había 92 GB en el `target` de un juego (65 de `incremental`), 88 GB de caché de Docker, 307 bases de pruebas sin dueño, 70 GB de compilaciones del CI y 20 GB de caché de Go.

- **Al cerrar una tarea, borra lo que creaste tú:** contenedores de prueba con `docker rm -f -v` (sin `-v` se queda su volumen), imágenes y modelos bajados para la ocasión, servidores, temporales y el `target` si pasa de 20 GB. Lo que otro paso todavía necesite se queda, y se dice cuándo se borra.
- **Rust:** `CARGO_INCREMENTAL=0` al compilar varias ramas en la misma carpeta; `incremental` crece sin tope.
- **Menos de 100 GB libres, o al terminar un trabajo grande:** mide antes de borrar (`docker system df`, `du -xh --max-depth=2`, tamaño del `ext4.vhdx` de WSL) y mira la última fecha de uso.

| Qué | Cómo se borra lo que no se usa |
|---|---|
| Caché de construcción de Docker | `docker builder prune -af --filter until=168h` |
| Volúmenes | Solo los sin nombre, sin contenedor y con más de 2 días, tras mirar qué base guardan. **Nunca** `docker system prune --volumes` ni `docker volume prune -a`: se llevan datos de otros proyectos |
| Caché de Go | Archivos sin uso en 5 días; `go clean -cache` la borra entera |
| `target` de Rust | `target/debug/incremental` y lo compilado del propio proyecto; las librerías externas se conservan |

- **Lo que creaste tú y se rehace solo** se borra sin preguntar. Lo de otra sesión o proyecto, también si es caché vieja; si guarda datos o no está claro, se pregunta.
- **Con algo en marcha no se limpia** (`Runner.Worker`, `cargo`, `go`, un contenedor encendido).
- **WSL no devuelve a Windows lo borrado:** el `ext4.vhdx` solo crece. Tras una limpieza grande se compacta con WSL apagado (`diskpart` → `compact vdisk`, pide administrador y el OK del usuario).
- En el PC de Stiven la limpieza de WSL ya es automática, una vez al día y sin trabajos en marcha: `C:\Users\stive\runner-propio\limpiar.sh`. Un proyecto nuevo que deje restos en otro sitio se añade ahí.
