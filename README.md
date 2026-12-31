# claude-toolkit

Configuración de Claude Code de GG Forge, portable a cualquier PC.

## Qué incluye

| Pieza | Qué hace |
|---|---|
| Plugin `stive-toolkit` | Reglas globales (idioma español, calidad de código, desarrollo con IA: especificar justo a tiempo, proceso proporcional al tamaño y verificar ejecutando) inyectadas en cada sesión |
| Skills `historia` y `pareja` | Claude las usa solo, sin `/`: `historia` antes de una funcionalidad nueva (criterios de aceptación, mini plan, fuera de alcance y, si falta información, una sola tanda de preguntas numeradas con respuesta recomendada, al estilo de `grill-me` de Matt Pocock) y `pareja` en código delicado (pagos, auth, borrado de datos…: lista de tests aprobada, ciclos rojo → verde, tests de propiedad para las reglas de lógica pura y un subagente que, sin ver la implementación, escribe tests para romperla). Adaptadas de [hola-ai](https://github.com/nschurmann/hola-ai) (MIT) |
| Skill `interfaz` y regla de productos | Al tocar una pantalla, Claude sigue el diseño propio del producto (`docs/diseno/DESIGN.md` y su imagen de referencia) y la revisa en capturas de móvil y escritorio (con Playwright CLI cuando trabaja sin ti), con sus estados y accesibilidad, más la revisión del código con `web-design-guidelines`. Al crear un producto nuevo, monta axe y capturas en los E2E, reglas de arquitectura en el linter y analíticas sin cookies: Cloudflare Web Analytics para visitas, o Umami si hay que medir clics o conversiones (`skills/interfaz/montaje.md`) |
| Skill `ci-rapido` | Al montar o cambiar un CI, o si tarda: medir antes, base de datos plantilla en los tests de integración, jobs en paralelo sin choques (varios runners, puertos libres), limpieza aunque se cancele y no repetir la misma batería en el PR y en `main`. Sin quitar ningún test |
| Regla de datos, skill `escrituras` y agente `auditor-escrituras` | Lo que no puede repetirse o romperse se garantiza en la base de datos (índice único, FK, CHECK), no solo en el código. Cada endpoint que crea, edita o borra lleva su batería de tests (duplicado, dos peticiones a la vez, otro cliente, borrar en uso) y un test guardián hace fallar el CI si una escritura nueva no tiene tests. Los tests crean sus propios datos y no dependen de la semilla. En la interfaz: las búsquedas al escribir llevan debounce (una petición al dejar de escribir) y todo control que escribe queda deshabilitado mientras su petición está en curso, con E2E que lo cuentan. Y cada campo que escribe el usuario se valida en el servidor (largo, rango, formato, una sola línea) con los mismos límites en la web. `herramientas.md` resume cómo hacerlo en Go, TypeScript (Drizzle, Prisma, D1), Rust y Firestore; el agente audita un producto existente y devuelve la tabla de huecos sin tocar nada |
| Skill `rust` | Plantilla estricta para proyectos de Rust, sacada de Brasaria: lints de `[workspace.lints]` activados en cada crate, `clippy.toml` que también prohíbe parar el hilo de Tokio o llamar fuera sin tiempo límite, `[profile.release]` con control de desbordes y `deny.toml`. Más lo que el linter no ve (tiempos límite, `spawn_blocking`, `.clone()` de más) y cómo encontrar consultas repetidas con `pg_stat_statements` |
| Skill `seguridad` | Lo que CodeQL y secret scanning de GitHub encontraron en los repos de GG Forge, como guía al escribir código que toca HTML, URL, expresiones regulares, contraseñas, firmas, logs, el navegador o secretos de prueba (antes era la regla 06; ahora la regla solo dice cuándo cargarla) |
| Skill `verificar` | La capa de verificación de la charla de Lauren Tan (SpaceX): cada corrección del usuario se convierte en un tipo, una regla del linter o un test; tests que intentan romper; evidencia al cerrar (tests, capturas, vídeo con Playwright CLI) y scripts `scripts/verificar.*` que se reutilizan; limpieza de restos y del disco (Docker, `target`, cachés, WSL) |
| Skill `rendimiento` | Lo barato que todo producto trae desde el primer día (fuente del sistema, imágenes WebP, rutas perezosas, `immutable` en archivos con huella, terceros solo donde se usan, servidor junto a la base), medir antes de optimizar (`EXPLAIN` con un año de datos, p95, Lighthouse en móvil, web-vitals), E2E en móvil y con red lenta, y lo que no se hace sin un número que lo pida |
| Skill `seo` | SEO de GG Forge y de sus productos: Claude sigue por iniciativa propia la guía [`gg-forge-kit/docs/seo.md`](https://github.com/GG-Forge-Dev/gg-forge-kit/blob/main/docs/seo.md) (mantener la de la empresa; en un producto nuevo, los pasos 0 a 7 y su hoja de producto en el repo del producto), desde cualquier carpeta |
| Skill `arte-de-juegos` y regla de juegos | Con qué se hace cada pieza de un juego (Blender por código como taller principal, efectos en el motor, IA 3D solo como ampliación de pago y con OK), reglas de trabajo, niveles de calidad que se añaden sin quitar los anteriores, errores ya vistos, sonido y licencias. Sale del arte de Brasaria |
| Regla de herramientas de terceros (`rules/07-terceros.md`) | Cómo se juzga una skill, plugin, MCP o CLI de otros antes de instalarla: primero ver si el toolkit ya lo cubre (y copiar la idea si vale), nada sin OK y siempre con una versión de al menos 7 días, sin hooks ajenos, sin cambiar el idioma de las respuestas, sin enrutar la suscripción ni cambiar de modelo, telemetría apagada, memoria y contexto propios, y que funcione en Windows |
| Quality gate (hook Stop) | Al terminar cada turno revisa los archivos cambiados con lo que cada proyecto ya tiene instalado: typecheck, lint y Knip (TS/JS); clippy y fmt (Rust, y avisa sin bloquear si le faltan los lints de la skill `rust`); gofmt y golangci-lint o `go vet` (Go); ruff, mypy o pyright, o al menos la sintaxis (Python); luacheck, selene, stylua o el `tools/check.js` de los addons (Lua). Bloquea solo si hay errores en lo que cambió Claude |
| `setup/install.*` | Instala y configura RTK (`rtk init -g`), graphify, Playwright CLI (capturas cuando Claude trabaja sin ti), la skill web-design-guidelines de Vercel (fijada a un commit), superpowers, context7, modern-web-guidance (guías web de Chrome, Edge, Firefox y MDN), frontend-design y este plugin. Las herramientas de terceros van con la versión más nueva que lleve al menos 7 días publicada |

**Las reglas caben enteras.** Claude Code corta a 10 000 caracteres lo que inyecta un hook y el modelo solo ve los primeros 2 000; por eso las reglas (`rules/`) dicen lo esencial y cuándo usar cada skill, y el detalle vive en las skills, que se cargan solo al hacer falta. `session-rules.mjs` avisa si pasan de 9 500.

RTK no va dentro del plugin: se configura con su propio `rtk init -g`, que es su forma oficial y evita avisos de "No hook installed".

Los **conectores** y las **skills de claude.ai** no van aquí: viajan con tu cuenta al iniciar sesión.

## Instalar en un PC nuevo

Requisitos: Claude Code, Node.js y Git.

```powershell
git clone https://github.com/GG-Forge-Dev/claude-toolkit.git
cd claude-toolkit
powershell -ExecutionPolicy Bypass -File setup\install.ps1
```

En macOS/Linux: `bash setup/install.sh`.

## Actualizar

1. Edita este repo (reglas en `plugins/toolkit/rules/`, skills en `plugins/toolkit/skills/`, agentes en `plugins/toolkit/agents/`, hooks en `plugins/toolkit/hooks/`).
2. Sube la `version` en `plugins/toolkit/.claude-plugin/plugin.json` y en `.claude-plugin/marketplace.json`.
3. Haz push. Con `"autoUpdate": true` en `extraKnownMarketplaces.stive` de `~/.claude/settings.json`, cada PC se actualiza solo a los pocos minutos de abrir una sesión, y las reglas valen desde la siguiente. Para no esperar: `claude plugin marketplace update stive` y luego `claude plugin update stive-toolkit@stive`.

## Desactivar el quality gate

- En un repo concreto: crea `.claude/no-quality-gate`.
- En todos: variable de entorno `CLAUDE_QUALITY_GATE=off`.
- Una regla concreta: renombra su `.md` en `rules/` a `.md.off`.

## Nota para el PC de la empresa

Algunas organizaciones bloquean los plugins o hooks personales con su configuración gestionada. Si no carga, revisa esa política antes de depurar.
