#!/usr/bin/env node
// Hook SessionStart: inyecta las reglas de ../rules/*.md como contexto de la sesión,
// igual que si estuvieran en el CLAUDE.md global.
// Desactivar una regla: borrar o renombrar su .md (p. ej. a .md.off).

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rulesDir = join(dirname(fileURLToPath(import.meta.url)), "..", "rules");
const rules = readdirSync(rulesDir)
  .filter((f) => f.endsWith(".md"))
  .sort()
  .map((f) => readFileSync(join(rulesDir, f), "utf8").trim());

const context =
  "Instrucciones globales del usuario (plugin stive-toolkit). Síguelas como si estuvieran en su CLAUDE.md:\n\n" +
  rules.join("\n\n");

// Claude Code corta a 10 000 caracteres el additionalContext de un hook: lo que pasa de ahí va a
// un archivo y el modelo solo ve los primeros 2 000. Las reglas tienen que caber enteras; el
// detalle va en skills, que se cargan solo cuando hacen falta.
const LIMIT = 9500;
const output = { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: context } };
if (context.length > LIMIT) {
  output.systemMessage =
    `stive-toolkit: las reglas ocupan ${context.length} caracteres y pasan del límite (${LIMIT}). ` +
    "Claude no las verá enteras: acórtalas y mueve el detalle a una skill.";
}
process.stdout.write(JSON.stringify(output));
