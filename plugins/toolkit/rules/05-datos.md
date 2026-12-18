# Datos que se crean, editan o borran
- Lo que no puede repetirse o romperse se garantiza **en la base de datos** (índice único, FK, CHECK, transacción), no solo en el código.
- Cada endpoint, acción o pantalla que crea, edita o borra lleva sus tests (duplicado, dos a la vez, otro cliente, borrar en uso), una sola recarga tras guardar, debounce en las búsquedas, un solo POST por doble clic y validación en el servidor: skill `escrituras`. Los tests crean sus propios datos.
