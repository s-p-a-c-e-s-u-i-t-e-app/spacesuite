# CHECKPOINT spaceSUITE — 21 dic 2026

## Hecho
- Video por Cloudflare Calls funcionando (audio y cámara probados con 2 y 3 personas).
- Ronda 4: el servidor saca a quien lleva 35 s sin señal; al volver a la app se reentra a la sala; botones de compartir pantalla solo donde funcionan.
- Ronda 5: conexión de video más rápida (sin esperar 3 s de ICE), detección de congelado en 12 s, ruta de video con consultas en paralelo.
- Limpieza: se quitó `www/`, zips, capturas y configs viejas. Tope de sala en 50.

## Si algo falla
Volver al commit `b5bb8db` (antes de la ronda 4) o `b63780c` (antes de la ronda 5).

## Pendiente
- Proteger mejor la ruta de video (límites por sala).
- NEXO. Galería + MODO. Reconexión móvil más fina.
- Quitar `@google/genai` de `package.json` junto con `bun.lock` (sin uso en el código).
