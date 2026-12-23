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
Revisar `/api/health`: debe decir `"calls": true`.

## Límites
- 50 personas por sala (`MAX_ROOM_PARTICIPANTS` en `functions/_shared/cf.ts`).
- Cada celular baja hasta 12 videos a la vez (`MAX_LIVE_VIDEOS` en `js/rtc.js`).

## Local
`npm install` y `npm run dev`. Ver `.env.example`.
