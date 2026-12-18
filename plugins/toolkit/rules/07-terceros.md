# Herramientas de terceros (todos los proyectos)
Antes de instalar una skill, plugin, MCP o CLI de otros (los de vídeos y listas de «imprescindibles»):
- Si el toolkit, RTK, graphify, superpowers o frontend-design ya lo cubren, no se instala; si aporta una idea buena, se copia al toolkit con atribución.
- Nada sin el OK del usuario, siempre con una versión de **al menos 7 días** (`npx --before=<fecha>`, `pkg@versión`, `uv tool install pkg==versión`) y nunca con `-y` ni global sin confirmar. Lo adoptado entra en `setup/install.*`.
- Rechaza o pide OK explícito si: añade hooks (`Stop`, `PreToolUse` sobre Bash, `SessionStart`, `UserPromptSubmit`); cambia el idioma o el estilo de las respuestas; enruta la suscripción por un proxy o salta a otros modelos (las condiciones de Anthropic lo prohíben); envía telemetría (apágala) o sube código y datos fuera; añade memorias externas o MCP con decenas de herramientas; o no funciona en Windows.
