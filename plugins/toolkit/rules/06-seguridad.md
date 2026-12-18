# Seguridad del código (todos los proyectos)
- Lo que viene de fuera entra como dato (`textContent`, argumentos), nunca como HTML o código; nada de secretos en logs ni en `localStorage`.
- Antes de escribir código que toca HTML, URL o redirecciones, expresiones regulares sobre texto de fuera, contraseñas o firmas, logs, el navegador o secretos de prueba, o al atender una alerta de CodeQL o secret scanning: skill `seguridad`.
