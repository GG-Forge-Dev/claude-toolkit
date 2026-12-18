# Instala toda la configuración de Claude Code en un PC Windows nuevo.
# Uso:  powershell -ExecutionPolicy Bypass -File setup\install.ps1
# Es idempotente: se puede ejecutar varias veces.

$ErrorActionPreference = 'Continue'

function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }

foreach ($req in 'claude', 'node', 'git') {
  if (-not (Has $req)) { Write-Host "Falta '$req'. Instálalo y vuelve a ejecutar este script." -ForegroundColor Red; exit 1 }
}

Step 'RTK (recorta la salida de comandos para ahorrar tokens)'
if (Has 'rtk') { Write-Host 'Ya instalado.' }
elseif (Has 'winget') { winget install --id rtk-ai.rtk -e --accept-source-agreements --accept-package-agreements }
else { Write-Host 'No hay winget: instala RTK a mano (https://github.com/rtk-ai/rtk). El plugin funciona sin él.' -ForegroundColor Yellow }
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
if (Has 'rtk') { rtk init -g --auto-patch }

# Herramientas de terceros: siempre la versión más nueva con al menos 7 días publicada (regla 07-terceros).
$before = (Get-Date).AddDays(-7).ToString('yyyy-MM-dd')

Step 'graphify (grafo de conocimiento del código)'
if (Has 'uv') { uv tool install graphifyy --exclude-newer $before --force; graphify install --platform claude }
else { Write-Host "Falta 'uv' (https://docs.astral.sh/uv/). Luego vuelve a ejecutar este script." -ForegroundColor Yellow }

Step 'Playwright CLI (capturas y pruebas del navegador cuando Claude trabaja sin ti)'
npm install -g @playwright/cli@latest --before=$before
if (Has 'playwright-cli') { playwright-cli install --skills --global }

Step 'Skill web-design-guidelines (Vercel, revisión del código de las pantallas)'
# Fijada a un commit revisado: el repo no publica versiones ni licencia, así que no se copia aquí.
$wdgSha = '53b6e3ddf96b3fa83af97b1783ed805b582ad3a7'
$wdg = Join-Path $HOME '.claude\skills\web-design-guidelines'
New-Item -ItemType Directory -Force (Join-Path $wdg 'references') | Out-Null
foreach ($f in 'SKILL.md', 'references/command.md') {
  Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/vercel-labs/agent-skills/$wdgSha/skills/web-design-guidelines/$f" -OutFile (Join-Path $wdg $f)
}

Step 'Plugins de Claude Code'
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

Step 'Listo'
Write-Host 'Abre una sesión nueva de Claude Code para que cargue todo.'
Write-Host 'Conectores y skills de claude.ai llegan solos al iniciar sesión con tu cuenta.'
