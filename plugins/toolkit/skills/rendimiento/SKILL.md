---
name: rendimiento
description: Use al montar un producto nuevo, cuando algo va lento (una pantalla, una consulta, el arranque), cuando las pruebas de navegador, Blender o el vídeo ocupan todo el PC, o antes de una optimización de rendimiento. Lo barato que todo producto trae desde el primer día, cómo medir antes de tocar nada (p95, EXPLAIN, Lighthouse, web-vitals) y qué no vale la pena hacer sin un número que lo pida.
---

# Rendimiento

Que la app no vaya lenta sin construir de más. Sale de revisar una lista popular de 27 optimizaciones contra Skalpos (2026-11-20): la mayoría ya venía resuelta por lo barato, y lo que faltaba era **medir**, no construir.

## 1. Lo barato, desde el primer día

Al montar un producto (o si falta en uno que ya existe y el usuario lo pide):

- **Fuentes:** la del sistema (`system-ui, …`) o una propia alojada en el producto, con 2 grosores como máximo. Nunca Google Fonts en caliente.
- **Imágenes:** las que sube el usuario se reducen en el cliente antes de subir (p. ej. 480 px en WebP) y se sirven con la URL con huella; las del producto, en WebP o SVG con `width` y `height`. La imagen más grande de la primera pantalla lleva `fetchpriority="high"` y nunca `loading="lazy"`.
- **JavaScript:** cada ruta con carga perezosa; los paneles internos, en un build aparte; los scripts de terceros (pagos, captcha, reproductores, analíticas) solo en la pantalla que los usa.
- **Caché:** los archivos con huella llevan `Cache-Control: public, max-age=31536000, immutable`; el HTML lleva `no-cache`. Detrás de una CDN, comprueba que el HTML también salga comprimido (un `no-transform` lo impide).
- **Servidor:** en la misma región que la base de datos, con pool de conexiones (mínimo, máximo y tiempos máximos de consulta y de bloqueo).
- **Datos:** ver la regla de datos (índice para cada filtro común, listados con tope) y la skill `escrituras` (debounce, una sola recarga por cambio).

## 2. Medir antes de optimizar

Sin un número de antes y después, la optimización no se hace. Qué medir según el síntoma:

| Síntoma | Cómo se mide |
|---|---|
| Una consulta o un informe lento | `EXPLAIN (ANALYZE, BUFFERS)` con un volumen realista (un año de datos de prueba), o `pg_stat_statements` en producción |
| El servidor responde lento | p95 por ruta (un middleware que registre la duración, o trazas de Sentry con muestreo bajo) |
| La primera carga | Lighthouse o PageSpeed en **móvil**, y con sesión si la pantalla la pide (sin sesión mide la entrada) |
| Lo que viven los usuarios | `web-vitals` (LCP, INP, CLS) enviado a Sentry o a un endpoint propio |
| Las pruebas de navegador, lentas y con el procesador libre | Un perfil de la carga (`Profiler` de CDP) junto a `performance.getEntriesByType('resource')`: si casi todo es `(idle)`, sobra espera, no faltan núcleos. Saltos iguales de unos 40 ms entre descargas son la red del servidor (`TCP_NODELAY`), no el juego |
| Una pantalla que se traba | React Profiler (o el del framework) en un celular de gama baja, antes de añadir `memo` |

## 3. Probar como el usuario

- En los E2E de los flujos críticos (entrar, la acción principal, pagar), un proyecto móvil (`devices['Pixel 7']`) además del de escritorio.
- Una prueba con red lenta (latencia alta con `Network.emulateNetworkConditions` de CDP) en el arranque y en la acción principal. Si el producto funciona sin conexión, también sin red.

## 4. La tarjeta gráfica

Por defecto, los navegadores de prueba dibujan con el procesador. En Brasaria (juego con WebGL), la batería bajó de 22 minutos a menos de 4 con la gráfica y 4 a la vez.

- **Playwright en Windows:** `launchOptions.args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']` cuando `process.platform === 'win32'`. En Linux sin gráfica (equipos de GitHub, sesiones en la nube) se queda `['--use-angle=swiftshader', '--enable-unsafe-swiftshader']`.
- **Playwright en WSL, también en un runner propio del CI:** la tarjeta llega por `/dev/dxg`. Si ese archivo existe: `args: ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist']` y `env: { ...process.env, GALLIUM_DRIVER: 'd3d12' }`. Sin esa variable cae en llvmpipe, que es el procesador, y no avisa.
- **Mejor aún: con el runner en WSL, abrir el navegador en Windows** (un 40 % menos de procesador). El servidor y la base se quedan en Linux. Ejemplo completo: `scripts/e2e.sh` de Brasaria. Lo que hay que saber:
  - Un job puede lanzar programas de Windows (`/mnt/c/…/node.exe`) sin instalar otro runner, si WSL se encendió desde la sesión del usuario: solo así hay tarjeta gráfica.
  - La carpeta web **entera** (sin `node_modules` ni lo compilado; hay pruebas que leen imágenes del producto) y Playwright se copian a una carpeta de Windows con nombre propio de la corrida. La desempaqueta el `tar.exe` de Windows, no el de Linux, que tarda siete veces más. Las variables pasan por `WSLENV`.
  - `http://127.0.0.1:<puerto>` de Linux se ve desde Windows. Lo que las pruebas ejecuten en Linux vuelve con `wsl.exe -u <usuario> --exec …`.
  - Al cancelar el job, Windows no se entera: un `trap` cierra con `taskkill /T` lo que salió de esa carpeta, trae `test-results` y borra la carpeta.
  - Prioridad baja (`os.setPriority(PRIORITY_BELOW_NORMAL)` en la configuración): los navegadores la heredan y no molestan a quien usa el PC.
- **Los gráficos no se bajan para ahorrar.** Con los bajos se gastaba un 46 % menos, pero se deja de probar el dibujo que ve el cliente (decisión de Stiven, 2026-12-30).
- **Con la tarjeta, varias a la vez.** Mismos 24 recorridos de Brasaria: de una en una, 158 s; de cuatro en cuatro, 45 s, con el mismo procesador (con el procesador dibujando: 70 s y el doble de gasto).
- **Si el producto elige la calidad según el equipo**, con la tarjeta sube sola y las pruebas ven otro camino del código. Fija la calidad en cada prueba que dependa de ella, o pásala por todas.
- **Mide el procesador del navegador entero**, no el de `time`: los procesos de Chromium no cuentan ahí. En Linux, `systemd-run --scope` y leer `cpu.stat` de su cgroup.
- **Comprueba que la usa:** fuera del navegador, el uso de la tarjeta por proceso (`Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine`, `pid_<PID>_*`) tiene que subir mientras trabaja. En la página, `WEBGL_debug_renderer_info` → `UNMASKED_RENDERER_WEBGL` debe decir el nombre de la tarjeta, no «SwiftShader» ni «llvmpipe».
- **Blender:** Cycles en la GPU (HIP en AMD, OptiX en NVIDIA) y un solo Blender a la vez. Cycles arranca en el procesador y no avisa, y Blender acepta `OPTIX` y `CUDA` sin error aunque no haya una NVIDIA: un `try/except` que prueba tipos en orden acaba en el procesador (pasó en Brasaria el 2027-01-01, con la CPU a 95 °C). Se elige por los dispositivos que hay, y sin tarjeta se para:

  ```python
  def usar_tarjeta(escena):
      p = bpy.context.preferences.addons["cycles"].preferences
      for tipo in ("HIP", "OPTIX", "CUDA"):
          tarjetas = [d for d in p.get_devices_for_type(tipo) if d.type == tipo]
          if not tarjetas:
              continue
          dedicadas = [d for d in tarjetas if not d.name.endswith("Graphics")] or tarjetas
          p.compute_device_type = tipo
          for d in p.get_devices_for_type(tipo):
              d.use = d in dedicadas
          escena.cycles.device = "GPU"
          return [d.name for d in dedicadas]
      raise SystemExit("Blender no encuentra la tarjeta gráfica: no se dibuja con el procesador")
  ```
- **Vídeo:** el codificador de la tarjeta en ffmpeg (`h264_amf` en AMD, `h264_nvenc` en NVIDIA).
- **Modelos de IA (voces, transcripción):** PyTorch con ROCm en Windows. Con tope de memoria (`torch.cuda.set_per_process_memory_fraction(0.8)`) y un solo modelo a la vez: sin él, lo que no cabe en la tarjeta se va a la memoria del PC y lo deja colgado (2026-12-30).
- **No pueden usarla:** compilar, typecheck y linters, bases de datos y pruebas sin pantalla. Tampoco los equipos de GitHub ni las sesiones en la nube, que no tienen. En una web sin WebGL ni canvas la ganancia no está medida: mide antes de prometerla.
- Las capturas que se comparan píxel a píxel se siguen generando como en el CI: cada tarjeta dibuja un poco distinto.
- Con el PC lleno, los fallos por tiempo no se tapan con reintentos ni más espera: mira qué proceso ocupa el procesador y repite con el PC libre.

## 5. El PC compartido

En el PC de Stiven trabajan a la vez varias sesiones, los runners del CI y él. El 2026-12-30 una grabación de voces dejó Windows con 0,2 GB libres: Linux se colgó y cortó el CI de otra sesión.

- **Antes de algo pesado, mira:** memoria libre (`(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1MB`), si el CI trabaja (`pgrep Runner.Worker` en WSL) y si otra sesión compila.
- **Un trabajo pesado a la vez.** Rust, con pocos trabajos (`CARGO_BUILD_JOBS=2` o 4) y `nice -n 15`; en Windows, prioridad por debajo de lo normal.
- **WSL tiene tope** en `.wslconfig`: 20 GB y 12 de los 16 hilos. No se sube sin el OK del usuario. Solo se reinicia sin nada en marcha ni en cola en ningún repo.
- **Nunca `pkill <nombre>`, `taskkill /IM` ni `Stop-Process -Name`:** el servidor o el navegador de otra sesión se llama igual. Cierra por PID, o enciende lo tuyo con `systemd-run --unit=<nombre propio>` y para esa unidad.
- **Un proceso que espera a otro** espera a su PID, no a una línea vieja de un registro.

## 6. Lo que no se hace sin un número que lo pida

Renderizar en el servidor una app detrás de login (rompe la app empaquetada y el modo sin conexión), virtualizar listas de cientos de filas, una cola de trabajos con framework para poco volumen, OpenTelemetry completo en un solo servicio, más instancias sin que suba el p95, esqueletos de carga cuando los datos ya salen de la caché.

## Al terminar

Una línea: qué se midió, el número de antes y de después, y qué se dejó sin hacer por no tener número.
