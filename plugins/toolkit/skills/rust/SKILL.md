---
name: rust
description: Use al empezar un proyecto o un crate de Rust, cuando el quality gate avisa de que a un proyecto de Rust le faltan lints, al escribir código con Tokio, sqlx o llamadas a servicios de fuera, o cuando un servidor de Rust va lento o hace muchas consultas a la base.
---

# Rust estricto

Lo que se pueda exigir con el compilador va en la configuración, no en un texto. Salió de Brasaria (servidor con axum y sqlx).

## 1. La configuración

En `plantilla/`, al lado de este archivo: `clippy.toml` y `deny.toml`, que se copian a la raíz, y `Cargo.toml`, cuyas tablas se añaden al de la raíz.

- **Cada crate del workspace** lleva esto en su `Cargo.toml`. Sin `[lints]` no se le aplica nada y nadie avisa; sin `publish = false`, `cargo deny` rechaza los crates propios por no tener licencia:
  ```toml
  [package]
  publish = false

  [lints]
  workspace = true
  ```
- **En el repo:** `Cargo.lock` dentro de git (lo pide `--locked`) y `/target` en `.gitignore`.
- **En el CI** (si el repo no tiene, skill `ci-rapido`): `cargo fmt --all --check`, `cargo clippy --workspace --all-targets --locked -- -D warnings`, `cargo test --workspace --locked` y `cargo deny --locked --all-features check`, este también cada semana: los fallos conocidos salen aunque nadie cambie el código.
- **Un programa de consola** escribe con `writeln!(std::io::stdout(), …)?` en vez de `println!`; un servidor, con `tracing`.

**En un proyecto que ya existe**, propónselo antes al usuario: puede dar cientos de avisos. Con su sí:

1. Pruebas de lo que hace hoy, si no las hay. Quitar un `unwrap` o un desborde cambia firmas (`Option`, `Result`) y a quien las usa.
2. Se activan todos y se cuentan con `cargo clippy --workspace --all-targets -- --cap-lints warn`. Sin `--cap-lints` se para en el primer crate que falla y parecen menos.
3. Se corrigen crate a crate, empezando por el que no depende de otros. Ninguno se baja a `warn` ni se tapa con `#[allow]`.

## 2. Lo que el linter no ve

| Qué | Cómo |
|---|---|
| Trabajo pesado dentro de `async` (contraseñas, imágenes, archivos grandes, cuentas de más de 1 ms) | `tokio::task::spawn_blocking`, con un `Semaphore` que ponga tope a cuántos van a la vez |
| Llamadas a servicios de fuera | Con tiempo límite propio (`tokio::time::timeout` o el del cliente), menor que el de la petición, y nunca con una transacción abierta |
| La base | `acquire_timeout` en el pool, `statement_timeout` y `lock_timeout` en cada conexión, y un `TimeoutLayer` para la petición entera |
| Respuestas que llegan a saltos de unos 40 ms | `axum::serve` no activa `TCP_NODELAY`: el último trozo espera a que el otro lado confirme el anterior. `listener.tap_io(\|s\| { if let Err(e) = s.set_nodelay(true) { tracing::debug!(%e); } })` (`axum::serve::ListenerExt`), con un test que mire `nodelay()` en una conexión aceptada. En Brasaria, cargar el juego en local bajó de 1,3 a 0,7 s |
| Una consulta por vuelta de un bucle (N+1) | Si la lista crece con los usuarios, una sola con `= ANY($1)` o un `JOIN`; varias escrituras iguales, con `UNNEST` |
| `.clone()` o `Arc<Mutex<…>>` para callar al compilador | Primero prestar (`&`), mover, o cambiar quién es el dueño. Un contador es un atómico; un mensaje entre tareas, un canal |

## 3. Encontrar las consultas repetidas

Un bucle con `.await` dentro es una sospecha, no un fallo: con dos bandos o tres archivos no pasa nada. Se mide:

1. Postgres con `-c shared_preload_libraries=pg_stat_statements` y `CREATE EXTENSION pg_stat_statements`, con el volumen de un año.
2. Por cada lectura: `SELECT pg_stat_statements_reset()`, una petición, y `SELECT calls, query FROM pg_stat_statements ORDER BY calls DESC`.
3. Lo que salga con `calls` igual al número de filas es un N+1. Se junta en una consulta y lleva un test que compara el coste con 1 fila y con 100 (`pg_stat_xact_user_tables`: `seq_scan + idx_scan` de la tabla, dentro de la misma transacción).

## 4. Pruebas que tardan poco

- **Un solo programa de pruebas por crate:** `tests/it/main.rs` con un `mod` por archivo. Cada archivo suelto en `tests/` se enlaza aparte y Cargo los corre uno detrás de otro. Un archivo que no esté en `main.rs` no corre y nadie avisa: que el CI lo compruebe.
- **Un crate que solo calcula, algo optimizado también al probar**, si sus pruebas hacen simulaciones o muchas cuentas. En Brasaria pasaron de 66 a 8 segundos, por 25 más de compilar cuando cambia ese crate. Los desbordes se siguen comprobando:
  ```toml
  [profile.dev.package.mi-crate-de-reglas]
  opt-level = 1
  ```

## Al terminar

Una línea: qué crates tienen los lints activados, qué dio `cargo deny` y qué se midió.
