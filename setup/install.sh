#!/usr/bin/env bash
# Instala toda la configuración de Claude Code en un PC macOS/Linux nuevo.
# Uso:  bash setup/install.sh
# Es idempotente: se puede ejecutar varias veces.

has() { command -v "$1" >/dev/null 2>&1; }
step() { printf '\n==> %s\n' "$1"; }

for req in claude node git; do
  has "$req" || { echo "Falta '$req'. Instálalo y vuelve a ejecutar este script."; exit 1; }
done

step 'RTK (recorta la salida de comandos para ahorrar tokens)'
if has rtk; then echo 'Ya instalado.'
elif has brew; then brew install rtk || echo 'Instala RTK a mano: https://github.com/rtk-ai/rtk'
else echo 'Instala RTK a mano: https://github.com/rtk-ai/rtk (el plugin funciona sin él).'
fi
has rtk && rtk init -g --auto-patch

# Herramientas de terceros: siempre la versión más nueva con al menos 7 días publicada (regla 07-terceros).
before=$(date -d '7 days ago' +%F 2>/dev/null || date -v-7d +%F)

step 'graphify (grafo de conocimiento del código)'
if has uv; then uv tool install graphifyy --exclude-newer "$before" --force && graphify install --platform claude
else echo "Falta 'uv' (https://docs.astral.sh/uv/). Luego vuelve a ejecutar este script."
fi

step 'Playwright CLI (capturas y pruebas del navegador cuando Claude trabaja sin ti)'
npm install -g @playwright/cli@latest --before="$before"
has playwright-cli && playwright-cli install --skills --global

step 'Skill web-design-guidelines (Vercel, revisión del código de las pantallas)'
# Fijada a un commit revisado: el repo no publica versiones ni licencia, así que no se copia aquí.
wdg_sha=53b6e3ddf96b3fa83af97b1783ed805b582ad3a7
wdg="$HOME/.claude/skills/web-design-guidelines"
mkdir -p "$wdg/references"
for f in SKILL.md references/command.md; do
  curl -fsSL "https://raw.githubusercontent.com/vercel-labs/agent-skills/$wdg_sha/skills/web-design-guidelines/$f" -o "$wdg/$f"
done

step 'Plugins de Claude Code'
claude plugin marketplace add anthropics/claude-plugins-official
claude plugin install frontend-design@claude-plugins-official
claude plugin marketplace add obra/superpowers-marketplace
claude plugin install superpowers@superpowers-marketplace
claude plugin marketplace add upstash/context7
claude plugin install context7@context7-marketplace
claude plugin marketplace add GoogleChrome/modern-web-guidance
claude plugin install modern-web-guidance@googlechrome
claude plugin marketplace add GG-Forge-Dev/claude-toolkit
claude plugin install stive-toolkit@stive

step 'Listo'
echo 'Abre una sesión nueva de Claude Code para que cargue todo.'
echo 'Conectores y skills de claude.ai llegan solos al iniciar sesión con tu cuenta.'
