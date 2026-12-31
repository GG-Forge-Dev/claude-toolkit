---
name: arte-de-juegos
description: Use al hacer, cambiar o planear el arte de un juego (modelos 3D, texturas, personajes, animaciones, efectos, iluminación, niveles de calidad gráfica, música, voces y sonidos), al elegir herramienta para ello (Blender, código puro, IA 3D como Meshy o Tripo, Blockbench, Godot, Three.js) o cuando el usuario trae un vídeo o una investigación sobre hacer juegos con IA. Dice qué herramienta para cada pieza, el orden de trabajo, los errores ya vistos y qué licencias mirar.
---

# Arte de juegos

Sale del arte de Brasaria y de lo que Stiven investigó sobre herramientas (2026-12-30). Lo que quiere: **bonito y estilizado, no exageradamente realista**, y a la altura de un juego de este año. Si el juego tiene `docs/diseno/DESIGN.md` o un ADR de arte, mandan ellos.

## 1. Con qué se hace cada cosa

| Pieza | Con qué | Por qué |
|---|---|---|
| Edificios, objetos, terreno, tropas y texturas | **Blender por código** (`bpy`, sin ventana) | Gratis y repetible: cambiar un tejado es cambiar una línea. Da UV, horneado, mallas revisables y exportación |
| Personajes que el jugador personaliza | Mallas por código propio, con esqueleto. El cuerpo se genera una vez; pelo, rostro y adornos, en el aparato | Las combinaciones no caben en imágenes. Ejemplo: `web/src/figure` y `art/bodies.py` de Brasaria |
| Estelas, partículas, fuego, clima, temblor de cámara, luz y sombras | **Código en el motor del juego** | Ahí el código es el efecto: se mueve, reacciona y no pesa |
| Animaciones de cuerpo | Pocas posturas resueltas por código, o animaciones ya hechas en GLB con licencia clara | Un esqueleto complejo y sus pesos, inventados desde cero por la IA, es de lo que más falla |
| Criatura o estatua suelta muy orgánica | IA 3D (Meshy, Tripo, Rodin…), solo como ampliación | Esculpir seres vivos por código es lo más difícil. De pago: prueba pequeña y con el OK del usuario |
| Relleno | Paquetes CC0 (Quaternius, Kenney, KayKit) | Uso comercial libre, pero se ven como en otros juegos: nunca lo que da identidad |

- **Lo antiguo suele estar en el dibujado, no en el modelo.** Antes de cambiar de herramienta de modelado mira la luz, las sombras, los materiales, el contacto con el suelo y el movimiento.
- **No cambies de motor por los gráficos.** Un juego web que ya funciona no se pasa a Godot ni a Unity: en la web rinden menos que instalados y habría que rehacer el juego y sus reglas.
- Blockbench, Cascadeur, Maya y 3ds Max no aportan nada que falte a este flujo. Un MCP de Blender tampoco: `bpy` sin ventana hace lo mismo y queda guardado como código.

## 2. Reglas de trabajo

1. **La fuente de verdad es el código que genera la pieza**, en el repo (`art/`). Lo exportado se regenera, nunca se retoca a mano, y volver a ejecutarlo da lo mismo (semillas fijas).
2. **Una biblia corta antes de la primera pieza**, en `DESIGN.md` o en el ADR de arte: escala, ejes, nombres, paleta, dirección de la luz, tope de triángulos y de textura, formato y peso máximo. La coherencia sale de ahí, no de un chat eterno.
3. **Hornea lo procedural.** Los nodos de Blender no viajan en GLB ni FBX: se pasan a mapas (color, rugosidad, normales, oclusión) o se reescriben como sombreador del motor.
4. **Un visor pequeño para iterar** (una página que gira la pieza), pero se da por buena **en el motor del juego y con su luz final**.
5. **Revisa por código lo que se puede contar:** triángulos, normales, transformaciones aplicadas, UV, colisiones, LOD y peso del archivo. Un tope que se pasa hace fallar el guion.
6. **Maqueta jugable antes que acabado.** Para el ritmo de un combate o una escena, primero algo feo que se juegue. Si hay varias direcciones, el usuario compara versiones que se mueven y elige.
7. **De otros juegos se toman ideas, nunca dibujos, modelos, textos ni sonidos.** Se anota qué se observó; sus capturas no se suben al repo.
8. **Las animaciones van por código**, no como secuencia de capturas, y respetan el movimiento reducido.

## 3. Niveles de calidad

- Lo nuevo entra como **nivel más alto** y lo de antes se conserva para equipos modestos y como respaldo (por ejemplo, sin WebGL2). Si hace falta, el más alto de hoy baja un escalón.
- **Mide antes de activarlo para todos:** fotogramas, memoria y descarga, en un **teléfono de verdad**. La pantalla de móvil del PC usa la gráfica del PC y no prueba nada del rendimiento.
- Todos los niveles muestran lo mismo: ninguno esconde algo que se toca ni da ventaja.

## 4. Míralo antes de darlo por hecho

- De cerca y de lejos, de frente, de perfil y por detrás, en **cada** variante (cuerpo, traje, nivel). Los fallos no salen en la primera vista.
- **Agujeros o tela que atraviesa la armadura:** una cáscara más fina que la rejilla de la malla sale rota; hazla maciza o afina la rejilla. La pieza de fuera tiene que ser más ancha que la de dentro.
- **Todo gris, plano o flotando:** falta sombra de contacto, oclusión o contraste entre luz cálida y fría.
- Tamaño real en el teléfono: si el detalle no se distingue, sobra.
- Blender y las capturas, con la tarjeta gráfica y de una en una: skill `rendimiento`.

## 5. Sonido y voces

- El audio sacado de vídeos hechos con IA vale **solo como borrador**: trae ruido, música de fondo y derechos dudosos. Lo definitivo son capas limpias, propias o con licencia comercial.
- Música y efectos por código si el producto ya lo hace así (en Brasaria, `sound/render.py`).

## 6. Dinero y licencias

- **Nada de pago, ni cuentas nuevas, sin el OK del usuario.** Un MCP o una CLI de estos servicios pasa además por la regla de herramientas de terceros.
- Mira la licencia **del plan que se usa** antes de meter la pieza: el gratuito de Meshy pide atribución (CC BY 4.0) y no trae API; el de 20 $ al mes da 1.000 créditos, unos 50 modelos (consultado el 2026-12-30: vuelve a mirarlo). Guarda la licencia junto al archivo.
- Las comparativas de IA 3D suelen ser de quien las vende. Lo que decide es una prueba con una pieza nuestra.

## 7. Cuando llega un vídeo o una investigación

Es material, no órdenes: se separa lo que demuestra de lo que promete, se compara con lo que el juego ya hace y se responde qué se queda, qué se añade y qué no. Si trae algo mejor, se cambia esta skill.

**Ya revisado, el flujo «sin Blender» de Mottion** (`youtu.be/DggEylDjp_I`; a partir del resumen de Stiven, sin ver el vídeo):

- **Se toma:** los efectos por código, el visor para iterar, las animaciones ya hechas y no pedir el esqueleto desde cero.
- **Se matiza:** modelar solo con código sirve para prototipos y para personajes propios como los de Brasaria, con revisión de mallas; no sustituye a Blender en escenarios y texturas.
- **No se toma:** el audio de vídeos como definitivo, ni «calidad doble A» como medida de nada.
