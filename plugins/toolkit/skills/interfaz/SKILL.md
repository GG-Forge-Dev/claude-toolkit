---
name: interfaz
description: Use al crear o cambiar una pantalla, una página o un componente visible de un producto (web o app). Hace que la interfaz siga el diseño propio del producto (docs/diseno/DESIGN.md y su imagen de referencia) y que la mires en capturas de móvil y escritorio, con sus estados y su accesibilidad, antes de darla por terminada.
---

# Interfaz

Que lo que ve el cliente sea coherente, cuidado y accesible, sin gastar de más. Cada producto tiene su propia identidad: el diseño sale de **su** `DESIGN.md`, nunca de otro producto ni de un estilo por defecto.

## 1. Antes de tocar la pantalla

- Lee `docs/diseno/DESIGN.md` del producto. Mira la imagen `docs/diseno/referencia.*` solo si la pantalla es nueva o si el `DESIGN.md` no aclara algo (una imagen cuesta muchos tokens).
- **Si no hay `DESIGN.md`, para antes de hacer pantallas y pregunta al usuario** (una sola pregunta) cómo seguir:
  1. **Me pasas una imagen de referencia** (la que prepara Andrés): la guardo en `docs/diseno/referencia.*` y escribo el `DESIGN.md` a partir de ella con `plantilla-design.md`.
  2. **Lo diseño yo con `/design`**: propongo el diseño, lo apruebas, y con eso escribo el `DESIGN.md`.
  3. **Si el producto ya tiene pantallas**: escribo el `DESIGN.md` a partir de cómo se ve hoy.
  No sigas con la interfaz hasta tener la respuesta. Si el usuario dice que siga sin diseño, imita las pantallas que ya existen y recuérdalo al terminar.
- Reutiliza los componentes y tokens del producto. Un color, una fuente o un tamaño que no esté en el `DESIGN.md` no se inventa: se propone añadirlo allí.

## 1a. Cuándo usar la skill `frontend-design` (si está instalada)

El plugin `frontend-design@claude-plugins-official` (de Anthropic) da dirección visual para que la interfaz no salga con el aspecto genérico «hecho por IA».
- **Úsala** cuando el producto **aún no tiene identidad**: al proponer el diseño en la opción 2 de arriba («Lo diseño yo») antes de escribir el `DESIGN.md`, o en una pantalla nueva entera que el `DESIGN.md` no cubre (una landing, un onboarding).
- **El `DESIGN.md` manda.** Si el producto ya tiene `DESIGN.md`, sus colores, fuentes, espaciados y componentes ganan siempre a lo que proponga `frontend-design`. Lo que ella sugiera fuera de eso se propone como cambio al `DESIGN.md`, nunca se aplica directo en la pantalla.
- En cambios pequeños sobre pantallas que ya existen, no hace falta.

## 1b. Constrúyela con lo que ya trae el navegador (solo web)

En la parte web de un producto (no en backend, bots ni infraestructura), antes de construir una pieza
con un patrón conocido, consulta la guía de Chrome, Edge, Firefox y MDN: así no salen patrones viejos ni
librerías de más. Viene en el plugin `modern-web-guidance@googlechrome`, que se actualiza solo.
- **Cuándo**: modales, popovers y menús; formularios y su validación; tablas; animaciones y transiciones;
  modo oscuro; rendimiento (LCP, INP, CLS, imágenes); limpiar HTML del usuario; fechas y zonas horarias.
  Para extensiones de Chrome, su skill `chrome-extensions`.
- **Cómo**: sigue su skill (`search` y luego `retrieve`), pero ejecuta su CLI siempre con la versión más
  nueva que lleve **al menos 7 días publicada**, nunca la recién salida: si una versión saliera
  comprometida, suele detectarse en esos días. En Windows usa `npx.cmd`:
  `npx -y --before=<fecha de hace 7 días, AAAA-MM-DD> modern-web-guidance@latest search "<consulta>"`.
- **Todo en español**: no añadas su sección final «### Modern Web Guidance» en inglés. En la línea de
  cierre de esta skill (punto 4) di, en español y sencillo, qué guías usaste y qué cambiaron.
- Si el plugin no está instalado, sigue sin él y avisa al usuario en una línea.

## 2. Mírala antes de darla por hecha

Captura **solo la pantalla que cambiaste**, en móvil (390×844) y escritorio (1280×800), y mírala de verdad: ¿se parece al `DESIGN.md`? ¿algo cortado, desalineado o ilegible? Si es una captura de verificación, usa escala reducida.

Con qué navegador:
- **Con el usuario delante**: Claude in Chrome o el navegador integrado de la app.
- **Sin el usuario** (de noche, sesiones o agentes desatendidos, CI): **Playwright CLI** (`playwright-cli`, su skill viene instalada), sin cabeza y con una sesión propia por tarea (`-s=<nombre>`), nunca con el Chrome real del usuario ni con sus sesiones iniciadas. Ejemplo: `playwright-cli -s=pantalla open http://localhost:5173/ruta`, `playwright-cli -s=pantalla resize 390 844`, `playwright-cli -s=pantalla screenshot` y al final `playwright-cli -s=pantalla close`. Para un flujo de varios pasos (registrarse, pagar), grábalo: `video-start evidencia.webm` … `video-stop`, con `video-show-actions` para que se vea cada clic. Guarda lo suyo en `.playwright-cli/`, que ya trae su propio `.gitignore`.
- Los E2E del producto siguen con `@playwright/test` (ver `montaje.md`).

**Mapa de funciones (`docs/mapa.md`).** Una lista corta de cada pantalla o función tal como la ve el cliente: su nombre, su ruta, cómo se llega (login, rol, datos que necesita) y sus estados. Sirve de vocabulario común («el panel de caja» es siempre la misma pantalla) y te evita explorar la app cada vez. Si existe, léelo antes de capturar; si no existe y vas a verificar pantallas, créalo la primera vez y mantenlo al día cuando una pantalla cambie de ruta o de nombre. Idea de la charla de Lauren Tan (SpaceX).

Revisa solo los estados que aplican a esa pantalla:

- **Vacío** (sin datos), **cargando**, **error** (incluido sin conexión si el producto funciona offline).
- **Texto largo** (nombres largos, otros idiomas si el producto los tiene) y números grandes.
- **Teclado**: se llega a todo con Tab, el foco se ve y Escape cierra lo que se abre.
- **Red**: si la pantalla guarda o carga datos, mira las peticiones de la acción (pestaña Network o `read_network_requests`): cada consulta una sola vez, sin repetidas tras guardar (ver la skill `escrituras`, «Una sola recarga por cambio»).
  - Si tiene un buscador, escribe letra por letra: debe salir una petición al dejar de escribir, no una por letra.
  - Si tiene botones que guardan, dales doble clic: debe salir una sola petición y el botón quedar deshabilitado mientras tanto.
- **Celular**: nada depende de pasar el mouse. Las ayudas largas van en un «¿Cómo funciona?» que se abre con un toque, no en un tooltip de hover; los objetivos táctiles miden al menos 44 px.
- **Navegación**: toda pantalla a la que se llega desde otra tiene cómo volver en el celular (un «← Volver a X» visible), sin depender del botón atrás del sistema.
- **Textos de ayuda**: cada paso que se le explica al usuario (asistentes, tooltips, «¿Cómo funciona?») sale de cómo funciona hoy el código, con los nombres reales de los botones; léelo antes de escribirlo.
- **Modo oscuro**, solo si el producto lo tiene.

## 3. Accesibilidad

- Si los E2E del producto ya pasan axe, basta con que sigan en verde.
- Si no: contraste suficiente (4.5:1 en texto normal), cada botón e input con nombre o etiqueta, imágenes con `alt`, objetivos táctiles de al menos 44 px y nada que dependa solo del color.
- Para una pantalla nueva entera o un flujo de compra/registro, pasa además la skill `design:accessibility-review` si está instalada. Para cambios pequeños no hace falta.

## 3a. Revisión del código de la pantalla (`web-design-guidelines`)

En la parte web, antes de darla por terminada, pasa la skill `web-design-guidelines` (de Vercel; la instala `setup/install.*`) **sobre los archivos de la pantalla que cambiaste**, no sobre todo el repo. Revisa el código contra más de 100 reglas (foco, formularios, animaciones, hidratación, URL, rendimiento) y devuelve hallazgos `archivo:línea`: corrígelos tú, sin preguntar.
- **El `DESIGN.md` manda**: si una regla choca con él, gana el `DESIGN.md` y lo dices en la línea de cierre.
- **Ignora la regla de «Title Case»** en títulos y botones: es una costumbre del inglés. En español va solo la primera letra en mayúscula.
- Las comillas tipográficas en español son « » (o “ ” dentro de ellas).
- Si la skill no está instalada, sigue sin ella y avisa en una línea.

## 4. Al terminar

Una línea: qué pantallas y estados miraste y qué corregiste. Si algo no se pudo comprobar (p. ej. no hay datos para el estado vacío), dilo.

## Montar esto en un producto nuevo

Ver `montaje.md` (axe y capturas en los E2E, reglas de arquitectura y analíticas: Cloudflare Web Analytics o Umami si hay que medir clics). Léelo solo al montar un producto o si el usuario lo pide.
