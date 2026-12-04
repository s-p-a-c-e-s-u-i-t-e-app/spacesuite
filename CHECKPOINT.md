# CHECKPOINT spaceSUITE — 3 dic 2026

Versión: JavaScript (applet 8d2241a9). La versión React (24ae8a3a) NO se tocó.

## Corregido
- No se escuchaba a los demás: audio rehecho.
- El video no conectaba sin Cloudflare Calls: el servidor ahora entrega la señal entre teléfonos.
- Apagar la cámara cortaba también el micrófono.
- El micrófono se guardaba siempre apagado en el servidor.
- Se podía entrar sin la clave de la sala.
- El primero en registrarse quedaba como administrador.
- Suplantación: cada sesión queda ligada a su dispositivo.
- Iconos de la app rotos; botón Salir cortado.
- Paquete listo para subir desde el panel de Cloudflare (incluye _worker.js).
- Paleta azul cobalto.

## Estado
- Hasta 50 personas por sala con codificación adaptativa inteligente y cuadrícula autoajustable.
- Ya no se usa Cloudflare Calls ni hace falta crear un Durable Object.
- Compartir pantalla: compatible con computadoras y navegadores con soporte de captura.

## Probado (navegador simulado, mismo equipo)
3 y 8 participantes: video, audio, micrófono, cámara, chat, salir, reconectar, sala llena,
clave incorrecta, sala de espera, compartir pantalla (escritorio).
NO probado: Cloudflare real, TURN de Metered, teléfonos reales, ruta con Durable Object.

## Cloudflare (proyecto Pages)
- Subir spacesuite-subir.zip en "Crear implementación".
- Vínculo D1: nombre DB, base "spacesuite".
- Variables: TURN_USERNAME, TURN_CREDENTIAL; opcionales ADMIN_EMAIL, ADMIN_PASSWORD, TURN_URLS.
- No agregar el vínculo ROOM ni ROOM_DO.
- Comprobar: /api/health debe mostrar "turn": true.

## Armar de nuevo
node build-web.mjs  (genera www/)

## Pendiente
- Envío real de correo (hoy el código de activación se muestra en pantalla) y "olvidé contraseña".
- Límite de intentos de inicio de sesión.
- Pagos, planes y Latidos no cobran ni validan nada.
- Notificaciones push sin configurar.
- Términos, privacidad y verificación de edad con abogado.
