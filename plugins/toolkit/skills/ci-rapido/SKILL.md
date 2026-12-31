---
name: ci-rapido
description: "Use al montar o cambiar el CI de un repo (GitHub Actions), cuando el CI tarda mucho, se queda en cola o repite las mismas pruebas en el PR y en main, o al escribir tests de integración contra una base de datos real. Hace el CI rápido sin quitar ninguna comprobación ni test: medir primero, base de datos plantilla, jobs en paralelo sin choques y limpieza aunque se cancele."
---

# CI rápido sin perder calidad

La meta es que el CI tarde lo que dura su job más largo, nunca quitar tests, lint ni comprobaciones para ganar tiempo. Lecciones del CI de Skalpos (2026-11): el paquete de tests más lento pasó de ~10 min a ~3 y los jobs dejaron de hacer cola.

**Cuándo corre: solo con el sí del usuario** (2026-12-30). Manda sobre lo que digan los demás puntos. La batería completa (recorridos de navegador, todas las pruebas) va en `workflow_dispatch`, sin `push`, `pull_request` ni horario. Antes de unir se pasa a mano solo lo corto de lo que se tocó, y la completa se le pregunta al usuario por tandas. No quita ninguna prueba: cambia cuándo se pasan.

## 1. Mide antes de tocar nada

- Tiempo en cola frente a tiempo de ejecución, por job: `gh api repos/<org>/<repo>/actions/runs/<id>/jobs --jq '.jobs[] | "\(.name) creado \(.created_at) inicio \(.started_at) fin \(.completed_at) runner=\(.runner_name)"'`. Si `inicio - creado` es grande, el problema es la cola (pocos runners), no el código.
- Pasos lentos: `--jq '.jobs[] | .name as $j | .steps[] | select(.completed_at) | "\($j)\t\((.completed_at|fromdateiso8601)-(.started_at|fromdateiso8601))s\t\(.name)"'`.
- Dentro de los tests, el tiempo por paquete o archivo (`go test` imprime `ok <paquete> <s>`; Vitest `--reporter=verbose`). Casi siempre lo lento es un solo paquete.

## 2. Tests contra una base real: plantilla, no migrar en cada test

Crear una base y aplicar todas las migraciones en cada test es lo que más tarda. En su lugar:

- Migrar **una sola vez** una base plantilla y, en cada test, `CREATE DATABASE <nueva> TEMPLATE <plantilla>`: cada test sigue con su base limpia y aislada.
- Nombre de la plantilla con el hash de las migraciones (si cambian, se crea otra y se borran las viejas).
- Varios procesos de test a la vez (uno por paquete) se coordinan con un candado (`pg_advisory_lock`) al crear la plantilla.
- Ejemplo: `server/internal/testdb/testdb.go` de Skalpos (un paquete pasó de ~10 min a ~3).
- Con D1/SQLite el equivalente es aplicar el esquema una vez y copiar el archivo o el estado.
- **Rust con `#[sqlx::test]`:** crea cada base a partir de `template1` y luego pasa lo que falte. Basta con migrar `template1` antes de las pruebas (`cargo sqlx migrate run --database-url …/template1`) en el Postgres de usar y tirar del CI, nunca en uno que se comparta. En Brasaria (191 migraciones, 2026-12-30), 64 pruebas pasaron de 92 a 43 s y Postgres de 261 a 105 s de procesador.
  - Las pruebas con `migrations = false` ya no nacen vacías: empiezan con `DROP SCHEMA public CASCADE; CREATE SCHEMA public`.
  - Varias que vacían su base a la vez agotan los bloqueos de Postgres («out of shared memory»): `-c max_locks_per_transaction=512`.
- Las migraciones se siguen pasando enteras desde cero al menos una vez por corrida: al crear la plantilla.

## 3. Jobs en paralelo sin que choquen

- Un runner solo ejecuta un job a la vez: con un runner, los jobs de un CI (y los de dos PR) hacen cola. En el runner propio (WSL del PC, porque la org no tiene minutos de Actions) se registran varios runners por repo; script de ejemplo: `C:\Users\stive\runner-propio\add-skalpos-runners.sh` (instalar servicios necesita el OK del usuario).
- Todos los runners de todos los repos del PC comparten la memoria de WSL (el tope está en `.wslconfig`). Con 6 de Skalpos y varios PR a la vez, WSL se quedó sin memoria: el OOM killer tumbó los runners y dejó contenedores huérfanos.
  - Antes de registrar o activar otro, mira la memoria libre en WSL (`free -h`) y cuántos hay activos, de todos los repos (`systemctl list-units 'actions.runner.*'`).
  - Como máximo, **3 trabajando a la vez por repo** en el PC de Stiven. Súbelo solo después de medir un CI con varios PR a la vez.
  - Un runner instalado como servicio queda habilitado y vuelve a arrancar al reiniciar. Para quitar uno, usa `systemctl disable --now <unidad>`: con solo `stop` vuelve en el siguiente reinicio.
- Un runner con systemd tiene que levantarse solo. La unidad que crea `svc.sh install` trae `Restart=no` y `OOMPolicy=stop`: si el OOM killer mata un proceso del job, systemd para todo el servicio y nadie lo vuelve a arrancar. El 2026-11-26 el CI de Partii pasó 4 horas en cola por eso.
  - Al registrar un runner (o el primero de una organización en esa máquina), crea el drop-in `/etc/systemd/system/actions.runner.<org hasta su primer guion>-.service.d/10-reinicio.conf`:
    ```ini
    [Unit]
    StartLimitIntervalSec=0

    [Service]
    Restart=always
    RestartSec=15
    OOMPolicy=continue
    ```
  - El OOM mata solo el proceso que toca, el runner vuelve a los 15 s y systemd nunca deja de reintentar. El directorio `<prefijo>-.service.d` vale para toda unidad que empiece por ese prefijo: también los runners que se registren después.
  - Después, `sudo systemctl daemon-reload` y `sudo systemctl restart <unidad>` de cada runner, y compruébalo con `systemctl show <unidad> -p Restart -p OOMPolicy -p DropInPaths` (debe decir `Restart=always`, `OOMPolicy=continue` y la ruta del drop-in). Escribir en `/etc/systemd` necesita el OK del usuario.
  - Referencia en el PC de Stiven: `/etc/systemd/system/actions.runner.GG-.service.d/10-reinicio.conf`.
- Varios runners en la misma máquina comparten puertos y Docker. Por eso:
  - servicios con puerto del host aleatorio (`ports: ['5432']` y leer `job.services.<svc>.ports['5432']`);
  - servidores de prueba en un puerto libre, nunca uno fijo;
  - contenedores con nombre propio de la corrida (`$GITHUB_RUN_ID`, `$GITHUB_JOB`) y la limpieza borra **solo los suyos**.
- Si las pruebas abren un navegador, en un runner propio dentro de WSL se abre el de Windows, con la tarjeta gráfica del PC: skill `rendimiento`, «La tarjeta gráfica».
- En el runner propio no se usa la caché de GitHub: los módulos y el almacén de paquetes ya quedan en el disco, y bajarlos de GitHub es más lento.

## 4. Limpiar siempre, también al cancelar

- Los pasos de limpieza llevan `if: always()` (corren también al cancelar el job).
- En un runner propio, los `services:` de GitHub dejan un volumen sin nombre por trabajo (el 2026-12-29 había 307). O la base se enciende con `docker run` y se borra con `docker rm -f -v`, o una limpieza diaria los quita (skill `verificar`, punto 4).
- Un contenedor que escribe como root en el workspace (p. ej. Playwright) hay que pararlo y devolver los archivos al usuario del runner; si no, el siguiente checkout falla con `EACCES`.
- `concurrency` con `cancel-in-progress` en ramas de PR (no en `main`) para no gastar runner en commits viejos.

## 5. Esperar el CI siempre con tope

- Nunca un `gh run watch` sin límite: `timeout 45m gh run watch <id> --exit-status` (en segundo plano si la herramienta lo permite). Un runner caído deja el job en cola para siempre y un watch sin tope espera con él.
- Si un job lleva más de 10 min en `queued`, mira los runners: `gh api repos/<org>/<repo>/actions/runners --jq '.runners[] | "\(.name) \(.status) ocupado=\(.busy)"'`.
- Si el runner sale `offline`, revisa su servicio en la máquina (`systemctl status <unidad>` y `journalctl -u <unidad> -n 50`) y avisa al usuario en ese momento, con lo que viste; no esperes a que termine el tope.

## 6. No repetir la misma batería

Caso real: al encender el PC había 23 corridas en cola, 19 de PR ya unidos.

- Decide **una** puerta por cambio y quita la otra:
  - Si se une con el CI del PR en verde, el CI de `main` solo se deja cuando prueba algo nuevo: la rama principal no exige estar al día y no hay merge queue.
  - Si quien trabaja ya pasó la batería completa sobre la rama puesta al día y une sin esperar, no hace falta repetirla en el CI. Un `main` rojo se arregla antes que nada.
- «La misma batería» se comprueba, no se supone: compara la lista de jobs del CI con lo que se corrió y di qué falta (copias, vulnerabilidades, una versión distinta de la base).
- Al unir un PR sin esperar, cancela sus corridas: `cancel-in-progress` no lo hace, porque nadie vuelve a empujar a esa rama. `gh run list --branch <rama> --json databaseId,status`, y `gh run cancel <id>` en las que no hayan terminado.
- Agrupa los cambios pequeños: cada unión lanza un CI y, casi siempre, un despliegue.

## 7. Que cada parte recuerde con qué archivos pasó (runner propio)

Una excepción por carpetas («si solo cambia `docs/`, no corras nada») se queda corta. Más simple y más seguro: cada parte de la batería (servidor, web, cada recorrido) apunta en el disco del runner la huella de los archivos que lee, y no se repite mientras sean los mismos. Con eso, un cambio de documentos no corre nada, `main` no repite lo que se acaba de unir y, si falla un recorrido, solo se repite ese. En Brasaria (2026-12-30), una batería de 33 minutos corría entera por un solo archivo `.md`.

- Un script con dos usos. `pending` calcula por parte `git ls-files -s -- <lo que lee> | sha256sum`, mira si existe `~/<repo>-passed/<parte>-<huella>` y escribe `si` o `no` en `$GITHUB_OUTPUT`; `done <parte>` crea el archivo, siempre como **último paso** de esa parte.
- Un trabajo inicial de segundos lo ejecuta; los demás llevan `needs` y un `if:` con su resultado. En una matriz, la lista sale de ahí: `pantalla: ${{ fromJSON(needs.falta.outputs.pantallas) }}`.
- La huella se define por **exclusión**: todo cuenta, menos lo que ninguna prueba lee. Entran también el propio workflow, los scripts, el lockfile y la versión de las herramientas. Antes, busca las pruebas que leen un documento (`include_str!`, `readFileSync`) y ponlas dentro; una comprobación en el CI falla si aparece otra.
- Las marcas caducan a las dos semanas (el navegador y la fecha también cambian), y `workflow_dispatch` lleva una opción para pasarlo todo a la fuerza.
- Pruébalo tocando un archivo de cada tipo y mirando qué partes pide, antes de fiarte.
- En los runners de GitHub el disco nace vacío: allí corre todo, sin cambiar nada.
- Ejemplo: `scripts/pending.sh` y `.github/workflows/ci.yml` de Brasaria.

## 8. Una prueba que falla a veces cuesta una batería entera

Antes de repetirla, mira qué se veía al fallar. En unos recorridos que comparten servidor, lo habitual es que otro recorrido cambie el mundo a la vez (en Brasaria, un jugador nació en el único hueco libre): se aísla lo que esa prueba mira, no se añade un reintento ni más espera. Después, 10 veces seguidas (`--repeat-each=10`) con los mismos trabajadores que el CI.
