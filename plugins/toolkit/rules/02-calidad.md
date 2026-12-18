# Calidad de código (todos los proyectos)
El plugin stive-toolkit ejecuta un quality gate (hook Stop) sobre los archivos cambiados, con lo que cada proyecto ya tenga instalado: typecheck, lint y Knip (TS/JS), clippy y fmt (Rust), gofmt y golangci-lint o `go vet` (Go), ruff y mypy o pyright (Python) y luacheck, selene, stylua o el `tools/check.js` de los addons (Lua). Si te bloquea, corrige la causa: nunca silencies con `any`, `@ts-ignore`, `eslint-disable`, `#[allow(...)]`, `//nolint`, `# noqa`, `# type: ignore`, `-- luacheck: ignore` ni bajando reglas.

Al escribir código:
- TypeScript siempre en modo estricto. No uses `any` (usa `unknown` y valida, p. ej. con Zod). Valida en los bordes: APIs, formularios y variables de entorno.
- No dejes código muerto: exports, archivos o dependencias sin usar. Si algo deja de usarse por tu cambio, bórralo.
- Rust: el código debe pasar `cargo fmt --check` y `cargo clippy --all-targets -- -D warnings`.
- Go: `gofmt` y `golangci-lint run` (o `go vet ./...`) limpios. Python: `ruff check` y `ruff format --check` limpios, con tipos en las funciones públicas. Lua de los addons: gramática de Lua 5.1 (la del juego) y el `.toc` al día.

Al empezar a trabajar en un repo, si falta alguno de estos puntos, **avisa al usuario en una línea y propón añadirlo** (no lo instales sin su OK; en repos del empleo puede haber políticas propias):
- `tsconfig.json` con `"strict": true`.
- Knip como devDependency, con `knip.json` y script `"knip"`.
- Rust: `cargo-deny` (`deny.toml`) y `cargo nextest` para los tests.
- Go: `.golangci.yml` (versión 2) y `golangci-lint` instalado en el PC; sin él, el gate solo corre `go vet`.
- Python: ruff en un `.venv` del proyecto (o `[tool.ruff]` en `pyproject.toml`); sin ruff, el gate solo revisa la sintaxis.
- Addons de WoW: el `tools/check.js` de `wow-addon-template` con `npm ci` hecho en `tools/`; sin él, el gate no revisa los `.lua`.
- `renovate.json` para actualizar dependencias.
- CI que ejecute typecheck, lint, tests, build y Knip/clippy en cada PR, con branch protection en la rama principal (no se mergea con CI en rojo).
- En apps desplegadas a producción: Sentry para errores.
