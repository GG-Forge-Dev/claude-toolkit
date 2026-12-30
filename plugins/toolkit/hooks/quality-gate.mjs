#!/usr/bin/env node
// Quality gate del plugin stive-toolkit para Claude Code (hook Stop).
// Al terminar cada turno, si hay archivos de código modificados en el repo git,
// ejecuta lo que el proyecto ya tenga instalado. Nunca descarga nada.
//   TS/JS:  typecheck, Biome o ESLint, Knip.
//   Rust:   cargo fmt --check, clippy -D warnings. Avisa, sin bloquear, si al
//           proyecto le faltan los lints estrictos de la skill `rust`.
//   Go:     gofmt -l y golangci-lint (si hay .golangci.*) o, si no, go vet.
//   Python: ruff check y ruff format --check (si el proyecto usa ruff), mypy o
//           pyright (si están configurados); sin ruff, al menos la sintaxis.
//   Lua:    luacheck, selene o stylua (si tienen su configuración) y el
//           tools/check.js de los addons de WoW (gramática de Lua 5.1 y el .toc).
//
// - Errores en archivos que cambiaste  -> bloquea (exit 2) y Claude los corrige.
// - Errores solo en otros archivos     -> aviso para ti, no bloquea.
// - Segundo intento fallido seguido    -> aviso, no bloquea (evita bucles).
// - Sin cambios desde la última pasada -> no hace nada (caché).
//
// Desactivar: variable CLAUDE_QUALITY_GATE=off, o crear .claude/no-quality-gate en el repo.

import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const CODE_EXT = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|astro|vue|svelte|rs|go|py|lua)$/i;
const MAX_LINES = 60;
const CMD_TIMEOUT = 180_000;
const IS_WIN = process.platform === "win32";

// Dónde empieza el proyecto de cada lenguaje. Python y Lua no siempre tienen un
// archivo que lo marque: entonces cuenta la raíz del repo.
// Lints que la skill `rust` pide en todo proyecto; la plantilla trae alguno más.
const RUST_LINTS = ["unsafe_code", "unwrap_used", "expect_used", "panic", "indexing_slicing", "arithmetic_side_effects", "allow_attributes", "await_holding_lock"];

const PROJECT = {
  rust: { markers: ["Cargo.toml"] },
  go: { markers: ["go.mod"] },
  python: { markers: ["pyproject.toml", "setup.cfg", "setup.py", "requirements.txt"], rootFallback: true },
  lua: { markers: [".luacheckrc", "selene.toml", "stylua.toml", ".stylua.toml"], toc: true, rootFallback: true },
  js: { markers: ["package.json"] },
};

const input = readStdin();
if (process.env.CLAUDE_QUALITY_GATE === "off") process.exit(0);

const cwd = input.cwd || process.cwd();
const root = sh("git rev-parse --show-toplevel", cwd).out.trim();
if (!root || !existsSync(root)) process.exit(0);
if (existsSync(join(root, ".claude", "no-quality-gate"))) process.exit(0);

const changed = changedFiles(root).filter((f) => CODE_EXT.test(f) && existsSync(join(root, f)));
if (changed.length === 0) process.exit(0);

// Caché: si los archivos cambiados no se han tocado desde la última pasada limpia, salir.
const cacheFile = join(tmpdir(), "claude-quality-gate", hash(root) + ".json");
const fingerprint = hash(changed.map((f) => f + ":" + statSync(join(root, f)).mtimeMs).join("|"));
if (readCache() === fingerprint) process.exit(0);

const changedAbs = changed.map((f) => resolve(root, f));
const projects = groupByProject(changedAbs);
const blocking = [];
const elsewhere = [];
const advice = [];

const CHECKS = { js: jsChecks, rust: rustChecks, go: goChecks, python: pythonChecks, lua: luaChecks };

for (const { dir, kind, files } of projects.values()) {
  if (kind === "rust") advice.push(...rustGaps(dir));
  for (const c of CHECKS[kind](dir, files)) {
    const r = sh(c.cmd, dir);
    // gofmt -l sale con 0 aunque haya archivos sin formato: los lista en la salida.
    if (r.ok && !(c.failOnOutput && r.out.trim())) continue;
    const lines = r.out.split(/\r?\n/).filter((l) => l.trim());
    const mine = [];
    let header = null; // p. ej. "Unused exports (2)" en Knip
    for (const l of lines) {
      if (mentionsAny(l, files, dir)) {
        if (header) mine.push(header), (header = null);
        mine.push(l);
      } else if (/\(\d+\)\s*$/.test(l)) header = l;
    }
    if (mine.length > 0) blocking.push({ name: c.name, dir, lines: mine });
    else if (!c.onlyChanged) elsewhere.push({ name: c.name, dir, count: lines.length });
  }
}

if (blocking.length === 0) {
  writeCache(fingerprint);
  const notes = [];
  if (elsewhere.length > 0) {
    const msg = elsewhere.map((e) => `${e.name} (${rel(e.dir)})`).join(", ");
    notes.push(`Quality gate: tus cambios pasan, pero hay errores preexistentes fuera de ellos en: ${msg}.`);
  }
  if (advice.length > 0)
    notes.push(`Quality gate: a este proyecto de Rust le falta la configuración estricta (skill rust): ${[...new Set(advice)].join("; ")}.`);
  if (notes.length > 0) out({ systemMessage: notes.join("\n") });
  process.exit(0);
}

const report = formatReport(blocking);
if (input.stop_hook_active) {
  // Ya hubo un intento de corrección en este turno: avisar sin volver a bloquear.
  out({ systemMessage: "Quality gate: siguen quedando errores tras el reintento.\n" + report });
  process.exit(0);
}
process.stderr.write(
  "Quality gate: hay errores en los archivos que modificaste. Corrígelos antes de terminar " +
    "(no desactives reglas ni uses any/@ts-ignore/#[allow] para silenciarlos).\n" + report + "\n",
);
process.exit(2);

// ---------- checks ----------

function jsChecks(dir, files) {
  const checks = [];
  const pkg = readJson(join(dir, "package.json")) || {};
  const scripts = pkg.scripts || {};
  const pm = packageManager(dir);

  const tcScript = ["typecheck", "type-check", "check-types", "tsc"].find((s) => scripts[s]);
  const tsc = findBin(dir, "tsc");
  if (tcScript) checks.push({ name: "typecheck", cmd: `${pm} run ${tcScript}` });
  else if (tsc && existsSync(join(dir, "tsconfig.json")))
    checks.push({ name: "typecheck", cmd: `${q(tsc)} --noEmit -p tsconfig.json --pretty false` });

  const biome = findBin(dir, "biome");
  const hasBiomeCfg = upFind(dir, ["biome.json", "biome.jsonc"]);
  const lintable = files.filter((f) => /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i.test(f));
  if (biome && hasBiomeCfg && lintable.length)
    checks.push({
      name: "biome",
      onlyChanged: true,
      cmd: `${q(biome)} check --no-errors-on-unmatched --reporter=summary ${lintable.map(q).join(" ")}`,
    });
  else if (scripts.lint) checks.push({ name: "lint", cmd: `${pm} run lint` });
  else {
    const eslint = findBin(dir, "eslint");
    if (eslint && lintable.length && hasEslintConfig(dir))
      checks.push({ name: "eslint", onlyChanged: true, cmd: `${q(eslint)} --format unix ${lintable.map(q).join(" ")}` });
  }

  const knip = findBin(dir, "knip");
  if (knip) {
    const knipRoot = upFind(dir, ["knip.json", "knip.jsonc", ".knip.json", "knip.ts", "knip.config.ts"]) || root;
    checks.push({ name: "knip", cmd: `${q(knip)} --no-progress --reporter compact`, cwd: knipRoot });
  }
  return checks.map((c) => ({ ...c, cmd: c.cwd && c.cwd !== dir ? `cd ${IS_WIN ? "/d " : ""}${q(c.cwd)} && ${c.cmd}` : c.cmd }));
}

function rustChecks() {
  return [
    { name: "cargo fmt", cmd: "cargo fmt --check" },
    { name: "clippy", cmd: "cargo clippy --quiet --all-targets --message-format short -- -D warnings" },
  ];
}

// Lo que le falta a la configuración de ese crate. Los lints del workspace solo valen en los crates que los activan.
function rustGaps(dir) {
  const own = tomlTables(join(dir, "Cargo.toml"));
  let top = dir;
  while (!tomlTables(join(top, "Cargo.toml")).some((t) => /^workspace(\.|$)/.test(t.name)) && top !== root && isInside(top, root)) top = dirname(top);
  const whole = tomlTables(join(top, "Cargo.toml"));
  const crate = own.some((t) => t.name === "package");
  const shared = own.some((t) => t.name === "lints" && /^workspace\s*=\s*true/m.test(t.body));
  const lints = (shared || !crate ? whole.filter((t) => t.name.startsWith("workspace.lints")) : own.filter((t) => t.name.startsWith("lints")))
    .map((t) => t.body).join("\n");
  const gaps = [];
  if (!lints) {
    const waiting = crate && !shared && whole.some((t) => t.name.startsWith("workspace.lints"));
    gaps.push(waiting ? `${rel(dir)}/Cargo.toml no activa los lints del workspace ([lints] workspace = true)` : "no hay lints en Cargo.toml");
  } else {
    const missing = RUST_LINTS.filter((l) => !new RegExp(`^${l}\\s*=.*"(deny|forbid)"`, "m").test(lints));
    if (missing.length > 0) gaps.push(`faltan los lints ${missing.join(", ")}`);
  }
  const release = [...whole, ...own].filter((t) => t.name === "profile.release").map((t) => t.body).join("\n");
  if (!/^overflow-checks\s*=\s*true/m.test(release)) gaps.push("[profile.release] sin overflow-checks = true");
  if (!upFind(dir, ["deny.toml", ".deny.toml"])) gaps.push("no hay deny.toml");
  return gaps;
}

// Las tablas de un TOML con sus líneas, sin comentarios. No hace falta más para mirar un Cargo.toml.
function tomlTables(file) {
  const tables = [];
  for (const line of readText(file).split(/\r?\n/)) {
    const header = /^\s*\[+\s*([^\]]+?)\s*\]+/.exec(line);
    if (header) tables.push({ name: header[1], body: "" });
    else if (tables.length > 0 && !/^\s*#/.test(line)) tables[tables.length - 1].body += line.trim() + "\n";
  }
  return tables;
}

function goChecks(dir, files) {
  const checks = [];
  const go = goTool("go");
  const gofmt = goTool("gofmt");
  // golangci-lint llama a `go` por su nombre: que lo encuentre aunque no esté en el PATH.
  if (go) process.env.PATH = dirname(go) + delimiter + process.env.PATH;
  if (gofmt) checks.push({ name: "gofmt", onlyChanged: true, failOnOutput: true, cmd: `${q(gofmt)} -l ${files.map(q).join(" ")}` });
  const lintExe = IS_WIN ? "golangci-lint.exe" : "golangci-lint";
  const lint =
    which("golangci-lint") || [join(homedir(), "go", "bin"), join(homedir(), "sdk", "bin")].map((d) => existing(join(d, lintExe))).find(Boolean);
  const lintCfg = upFind(dir, [".golangci.yml", ".golangci.yaml", ".golangci.toml", ".golangci.json"]);
  if (go && lint && lintCfg) checks.push({ name: "golangci-lint", cmd: `${q(lint)} run ./...` });
  else if (go) checks.push({ name: "go vet", cmd: `${q(go)} vet ./...` });
  return checks;
}

function pythonChecks(dir, files) {
  const checks = [];
  const pyproject = readText(join(dir, "pyproject.toml"));
  const ruffCfg = upFind(dir, ["ruff.toml", ".ruff.toml"]) || /^\[tool\.ruff/m.test(pyproject);
  const venvRuff = venvBin(dir, "ruff");
  const ruff = venvRuff || (ruffCfg && which("ruff"));
  const list = files.map(q).join(" ");
  if (ruff) {
    checks.push({ name: "ruff", onlyChanged: true, cmd: `${q(ruff)} check --output-format concise ${list}` });
    checks.push({ name: "ruff format", onlyChanged: true, cmd: `${q(ruff)} format --check ${list}` });
  } else {
    // Sin ruff, al menos la sintaxis, con el Python del proyecto y sin escribir .pyc.
    const py = venvBin(dir, "python") || which("python3") || which("python") || which("py");
    const script = join(dirname(fileURLToPath(import.meta.url)), "py-syntax.py");
    if (py) checks.push({ name: "sintaxis de Python", onlyChanged: true, cmd: `${q(py)} ${q(script)} ${list}` });
  }
  const mypyCfg = upFind(dir, ["mypy.ini", ".mypy.ini"]) || /^\[tool\.mypy\]/m.test(pyproject);
  const pyrightCfg = upFind(dir, ["pyrightconfig.json"]) || /^\[tool\.pyright\]/m.test(pyproject);
  const mypy = mypyCfg && (venvBin(dir, "mypy") || which("mypy"));
  const pyright = pyrightCfg && (venvBin(dir, "pyright") || which("pyright") || findBin(dir, "pyright"));
  if (mypy) checks.push({ name: "mypy", cmd: `${q(mypy)} --no-color-output --no-error-summary ${list}` });
  else if (pyright) checks.push({ name: "pyright", cmd: `${q(pyright)} ${list}` });
  return checks;
}

function luaChecks(dir, files) {
  const checks = [];
  const list = files.map(q).join(" ");
  const tool = (bin, cfgs, cmd, name) => {
    const b = cfgs.some((c) => upFind(dir, [c])) && which(bin);
    if (b) checks.push({ name, onlyChanged: true, cmd: `${q(b)} ${cmd} ${list}` });
  };
  tool("luacheck", [".luacheckrc"], "--formatter plain --no-color", "luacheck");
  tool("selene", ["selene.toml"], "--display-style quiet", "selene");
  tool("stylua", ["stylua.toml", ".stylua.toml"], "--check", "stylua");
  // Addons de WoW de GG Forge (plantilla wow-addon-template): gramática de Lua 5.1 y el .toc.
  if (existsSync(join(dir, "tools", "check.js")) && existsSync(join(dir, "tools", "node_modules")))
    checks.push({ name: "check del addon", cmd: "node tools/check.js" });
  return checks;
}

// ---------- helpers ----------

function kindOf(f) {
  const ext = f.toLowerCase().split(".").pop();
  return { rs: "rust", go: "go", py: "python", lua: "lua" }[ext] || "js";
}

function groupByProject(files) {
  const map = new Map();
  for (const f of files) {
    const kind = kindOf(f);
    const { markers, toc, rootFallback } = PROJECT[kind];
    const isProject = (d) => markers.some((m) => existsSync(join(d, m))) || (toc && hasToc(d));
    let d = dirname(f);
    while (!isProject(d) && isInside(d, root) && d !== root) d = dirname(d);
    if (!isProject(d)) {
      if (!rootFallback) continue;
      d = root;
    }
    const key = kind + "|" + d;
    if (!map.has(key)) map.set(key, { dir: d, kind, files: [] });
    map.get(key).files.push(f);
  }
  return map;
}

function hasToc(d) {
  try {
    return readdirSync(d).some((n) => n.toLowerCase().endsWith(".toc"));
  } catch {
    return false;
  }
}

// Ruta de un programa en el PATH, o null. En Windows salta el atajo de la Microsoft Store.
function which(name) {
  const r = sh(IS_WIN ? `where ${name}` : `command -v ${name}`, root);
  if (!r.ok) return null;
  return r.out.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !/WindowsApps/i.test(l)) || null;
}

function existing(p) {
  return p && existsSync(p) ? p : null;
}

// go y gofmt: el PATH, GOROOT o las instalaciones habituales (también ~/sdk/go y ~/sdk/goX.Y).
function goTool(name) {
  const exe = IS_WIN ? name + ".exe" : name;
  const dirs = [process.env.GOROOT && join(process.env.GOROOT, "bin"), IS_WIN ? "C:\\Program Files\\Go\\bin" : "/usr/local/go/bin"];
  try {
    const sdk = join(homedir(), "sdk");
    const versions = readdirSync(sdk).filter((n) => /^go(\d|$)/.test(n)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    dirs.push(...versions.map((v) => join(sdk, v, "bin")));
  } catch {}
  return which(name) || dirs.map((d) => d && existing(join(d, exe))).find(Boolean) || null;
}

// Un ejecutable del entorno virtual del proyecto (.venv o venv), buscando hacia la raíz del repo.
function venvBin(dir, name) {
  const sub = IS_WIN ? ["Scripts", name + ".exe"] : ["bin", name];
  let d = dir;
  while (true) {
    for (const v of [".venv", "venv"]) {
      const p = join(d, v, ...sub);
      if (existsSync(p)) return p;
    }
    if (d === root || !isInside(d, root)) return null;
    d = dirname(d);
  }
}

function readText(p) {
  try {
    return readFileSync(p, "utf8");
  } catch {
    return "";
  }
}

function mentionsAny(line, files, dir) {
  const l = line.replace(/\\/g, "/").toLowerCase();
  return files.some((f) => {
    const a = relative(dir, f).replace(/\\/g, "/").toLowerCase();
    const b = relative(root, f).replace(/\\/g, "/").toLowerCase();
    return l.includes(a) || l.includes(b);
  });
}

function formatReport(items) {
  const lines = [];
  for (const b of items) {
    lines.push(`[${b.name}] ${rel(b.dir) || "."}`);
    lines.push(...b.lines.map((l) => "  " + l.trim()));
  }
  if (lines.length > MAX_LINES) {
    const rest = lines.length - MAX_LINES;
    return lines.slice(0, MAX_LINES).join("\n") + `\n  ... y ${rest} líneas más`;
  }
  return lines.join("\n");
}

function changedFiles(dir) {
  const r = sh("git status --porcelain --untracked-files=all", dir);
  return r.out
    .split(/\r?\n/)
    .filter((l) => l.length > 3 && !l.startsWith(" D") && !l.startsWith("D "))
    .map((l) => {
      let p = l.slice(3);
      if (p.includes(" -> ")) p = p.split(" -> ").pop();
      return p.replace(/^"|"$/g, "");
    });
}

function packageManager(dir) {
  const has = (cmd) => sh(IS_WIN ? `where ${cmd}` : `command -v ${cmd}`, dir).ok;
  if (upFind(dir, ["pnpm-lock.yaml"])) return has("pnpm") ? "pnpm" : "npx --no-install pnpm";
  if (upFind(dir, ["bun.lock", "bun.lockb"]) && has("bun")) return "bun";
  if (upFind(dir, ["yarn.lock"]) && has("yarn")) return "yarn";
  return "npm";
}

function findBin(dir, name) {
  let d = dir;
  while (true) {
    for (const n of IS_WIN ? [name + ".cmd", name] : [name]) {
      const p = join(d, "node_modules", ".bin", n);
      if (existsSync(p)) return p;
    }
    if (d === root || !isInside(d, root)) return null;
    d = dirname(d);
  }
}

function upFind(dir, names) {
  let d = dir;
  while (true) {
    if (names.some((n) => existsSync(join(d, n)))) return d;
    if (d === root || !isInside(d, root)) return null;
    d = dirname(d);
  }
}

function hasEslintConfig(dir) {
  return !!upFind(dir, [
    "eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", "eslint.config.ts",
    ".eslintrc", ".eslintrc.js", ".eslintrc.cjs", ".eslintrc.json",
  ]);
}

function sh(cmd, dir) {
  try {
    const out = execSync(cmd, { cwd: dir, stdio: ["ignore", "pipe", "pipe"], timeout: CMD_TIMEOUT, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" } });
    return { ok: true, out };
  } catch (e) {
    return { ok: false, out: `${e.stdout || ""}\n${e.stderr || ""}` };
  }
}

function isInside(child, parent) {
  const r = relative(parent, child);
  return r === "" || (!r.startsWith("..") && !r.includes(":"));
}

function rel(d) {
  return relative(root, d).split(sep).join("/");
}

function q(s) {
  return /[\s&()^]/.test(s) ? `"${s}"` : s;
}

function hash(s) {
  return createHash("sha1").update(s).digest("hex").slice(0, 16);
}

function readJson(p) {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

function readCache() {
  try {
    return readFileSync(cacheFile, "utf8");
  } catch {
    return null;
  }
}

function writeCache(v) {
  try {
    mkdirSync(dirname(cacheFile), { recursive: true });
    writeFileSync(cacheFile, v);
  } catch {}
}

function readStdin() {
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

function out(obj) {
  process.stdout.write(JSON.stringify(obj));
}
