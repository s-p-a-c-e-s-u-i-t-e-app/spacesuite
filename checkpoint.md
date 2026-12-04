# CHECKPOINT: spaceSUITE

## 1. Identificación y Estado del Proyecto
- **Proyecto**: spaceSUITE
- **Applet ID actual**: `8d2241a9-1dd8-4306-af0f-6a6ac76bc877`
- **Otra versión referenciada (React 19 / Vite)**: `24ae8a3a-442b-4276-8d63-3374ea075fec`
- **Arquitectura actual en esta versión**: SPA WebRTC Full-Stack sobre Node.js / Cloudflare Workers y Durable Objects.

---

## 2. Identidad Visual y Marca
- **Fondo Espacial**: `#04060B` (negro espacial profundo 100dvh).
- **Acento Primario**: `#34D399` (verde esmeralda brillante para llamadas a la acción, botones activos, indicador de estado).
- **Acento Secundario / Gradientes**: Cobalto espacial (`#254194` a `#090F26`).
- **Alerta / Destacados**: `#DC143C` (rojo carmesí para "PRIVADAS" y badges de notificación).
- **Gris de soporte**: `#94A3B8` (plata para subtítulos y bordes sutiles).
- **Tipografía**: Inter / Inter Display.

---

## 3. Estructura de Archivos Clave
- `index.html`: Portada de bienvenida (`#landing-screen`) con isotipo de lente espacial y botón PWA `beforeinstallprompt`. Layout completo 100dvh para videollamada tipo Zoom.
- `styles.css`: Sistema completo de estilos, animaciones HUD, dock flotante y mosaicos.
- `app.js`: Inicialización de la SPA, enrutamiento por hash/search (`?room=...`), montaje de vistas.
- `js/room-ui.js`:
  - Controlador de la sala (`RoomController`).
  - Mosaico responsivo autoajustable con CSS Grid (1 a 20 participantes simultáneos).
  - HUD táctil ocultable automáticamente tras 3.8 segundos de inactividad o con un toque en pantalla.
  - Modo compartir pantalla: video principal en `object-fit: contain` con tira horizontal flotante de cámaras en la parte superior.
  - Ventana flotante de chat WebSocket en tiempo real (`#chatp`), desacoplada del área de video.
  - Notificaciones flotantes discretas ("X entró a la sala") con tono sintetizado vía Web Audio API.
- `js/rtc.js`:
  - `RoomEngine`: señalización WebSocket a Cloudflare Durable Objects.
  - Conexión SFU vía Cloudflare Calls con fallback a RTCPeerConnection P2P / Metered TURN/STUN.
  - Gestión de tracks de audio y video, selección de cámaras frontal/trasera y compartir pantalla.
- `js/lobby.js`: Gestión de salas privadas, claves de suite, selector de planes y latidos.
- `js/push.js`: Integración de notificaciones push vía SDK de OneSignal (`syncOneSignalRoomTag`).
- `js/media-playlist.js`: Transmisión de contenidos multimedia y listas de reproducción compartidas.
- `workers/app.ts` y `workers/room-do.ts`: Implementación de Cloudflare Durable Objects para la persistencia del estado de las salas y señalización WebRTC.
- `dev-server.mjs`: Servidor de desarrollo local con emulación de base de datos SQLite (`.data/spacesuite.sqlite`).

---

## 4. Estado de las Funcionalidades Recientes
1. **Resolución de superposiciones**: Se eliminó la colisión del panel de chat `#chatp` con los controles inferiores y superiores. El chat ahora es un modal flotante accesible desde el botón `#tChat` en la barra superior.
2. **Safe areas móviles**: Configuración de `padding` dinámico (`env(safe-area-inset-top)` y `env(safe-area-inset-bottom)`) para evitar solapamientos con la barra de estado o navegación del sistema operativo.
3. **Múltiples participantes**: Mosaico autoajustable probado y compilado correctamente sin errores de sintaxis ni de dependencias.
