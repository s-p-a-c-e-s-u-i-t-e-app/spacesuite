# spaceSUITE

Videollamadas web en salas privadas. Corre como Worker de Cloudflare llamado `spacesuite`.

## Piezas
- `index.html`, `app.js`, `styles.css`, `js/`: la app (sin compilar).
- `js/rtc.js`: sala, chat y conexión de video. `js/room-ui.js`: pantalla de la sala.
- `sfu-engine.js`: motor de video (después NEXO). Avisa qué mostrar; no dibuja nada.
- `workers/app.ts`: entrada del Worker. Ruta `/api/calls/sfu` habla con Cloudflare Calls.
- `functions/`: API y la sala en tiempo real (`durable/RoomDurableObject.ts`).
- `js/update.js` y `version.json`: aviso de actualización. Al publicar, sube el número en los dos.
- `sw.js`: caché de la app. Súbele el número de versión cuando cambies archivos de la app.
- `src/`: solo para el servidor local de pruebas (`dev-server.mjs`).

## Despliegue
Se despliega con `wrangler.worker.toml`. Secretos en Cloudflare:
`CLOUDFLARE_CALLS_APP_ID` y `CLOUDFLARE_CALLS_APP_SECRET`.
Variables: `ADMIN_EMAIL`, `GEMINI_API_KEY` (Preguntar de SUPER KEY), `SUITES` (1 = cobro encendido),
`CLIP_ONE`, `CLIP_X`, `CLIP_DELUXE`, `PAGO_SPEI`, `PAGO_TIENDA`.
Revisar `/api/health`: debe decir `"calls": true`.

## Límites
- 50 personas por sala (`MAX_ROOM_PARTICIPANTS`) con `SUITES` apagado.
- Con `SUITES=1`: sin pase 4 (20 min), One 4, X 10, Deluxe 20.
- Las salas del administrador no tienen tope práctico.
- Cada celular baja hasta 12 videos a la vez (`MAX_LIVE_VIDEOS` en `js/rtc.js`).

## Local
`npm install` y `npm run dev`. Ver `.env.example`.
