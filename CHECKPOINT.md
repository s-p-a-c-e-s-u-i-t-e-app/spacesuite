# CHECKPOINT spaceSUITE — 22 dic 2026

## Hecho
- Video por Cloudflare Calls funcionando (audio y cámara probados con 2 y 3 personas).
- Ronda 4: el servidor saca a quien lleva 35 s sin señal; al volver a la app se reentra a la sala; botones de compartir pantalla solo donde funcionan.
- Ronda 5: conexión de video más rápida (sin esperar 3 s de ICE), detección de congelado en 12 s, ruta de video con consultas en paralelo.
- Limpieza: se quitó `www/`, zips, capturas y configs viejas. Tope de sala en 50.

- Ronda 6: el video solo lo usa quien está dentro de la sala; tope por persona; se quitaron las rutas de video sin uso.

- Ronda 7: el relevo (TURN) solo se entrega a quien está dentro de una sala.

- Ronda 8: cámara en 720p; con hasta 6 personas ya no se baja la calidad.\n\n- Ronda 9: revisión de botones encimados en celular (Salir flotante y etiqueta de Micrófono).

- Se borraron los archivos de la versión anterior (Pages).

- Ronda 10: tras apagar y prender la pantalla vuelven video y micrófono; botón "Transmitir" visible en Android; la app abre sin esperar a Google ni avisos.
- Ronda 11: si la otra persona sale a otra app o bloquea, en vez de imagen pegada se muestra su inicial (por probar en celular).

- 7.0: nuevo estilo del prototipo (theme.css): portada, video de borde a borde, comandos finos con abanicos flotantes (compartir y vista), todo traslúcido. Para volver atrás, revertir esta ronda.

- 7.1: ya no se duplica tu entrada al volver a abrir la sala. SUPER KEY flotante (js/superkey-bubble.js): dictar, frases, traducir (MyMemory), insignias, mostrar, preguntar, expulsar. Regla: solo recursos sin costo. Pendiente: planes/prueba/pagos con aprobación; salas de 4 directas entre teléfonos. Además: la S del logo en lugar de la inicial y "· ya vuelve" en vez de "ausente".

## Si algo falla
Volver al commit `b5bb8db` (antes de la ronda 4) o `b63780c` (antes de la ronda 5) o `949d7a3` (antes de la ronda 6) o `cf408c9` (antes de la ronda 7) o `0dc1aa9` (antes de la ronda 8) o `dc07cf1` (antes de la ronda 9) o `97e4229` (antes de la ronda 10) o `a88518c` (antes de la ronda 11).

## Pendiente
- Probar en 2 celulares el video protegido.
- NEXO. Galería + MODO. Reconexión móvil más fina.
- Quitar `@google/genai` de `package.json` junto con `bun.lock` (sin uso en el código).
