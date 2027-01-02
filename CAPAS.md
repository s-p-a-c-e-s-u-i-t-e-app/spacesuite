# Mapa de capas (paso 1, solo lectura)

Generado el 2 ene 2027 desde `styles.css` y `theme.css` de main (9f18a36). Cada fila es una regla con `z-index` o con `position: fixed`.

Totales: 80 reglas con capa o posición fija; 80 con `z-index` explícito.

## Problema

- Los valores de `z-index` van de -1 a 2147483001 (el máximo del navegador), con saltos sin razón: 99999, 100000, 2147482000, 2147483000, 2147483001.
- Varias capas de alerta o bloqueo (`.ss-update-banner`, `.ss-camask`, `.ss-confirm`, `#ss-miplan`) compiten en el mismo 2147483000.
- Hay reglas de `z-index` en `theme.css` que pisan a `styles.css` con `!important`, así que el orden real no se ve en un solo archivo.

## Escala propuesta (5 niveles)

| Nivel | Valor | Qué va aquí |
|---|---|---|
| 0 | 0 | Video, cámaras y fondo de la sala |
| 1 | 10 | Barras y controles fijos (barra inferior, menús de vista, botones flotantes, KI flotante) |
| 2 | 30 | Paneles y hojas (chat, sheet, panel de KI, Reacciones, anfitrión) |
| 3 | 60 | Mensajes flotantes y avisos rápidos (toast, mensajes sobre el video, banner de sala) |
| 4 | 100 | Diálogos modales y confirmaciones (confirm, cámara bloqueada, plan, actualizar, pausa) |

## Mapa actual (ordenado de abajo hacia arriba)

| z-index | Archivo | Fija | Selector |
|---|---|---|---|
| -1 | theme.css | - | `#ui .ss-hud-top::before` |
| 0 | styles.css | fixed | `.pre-bg` |
| 1 | styles.css | fixed | `#grid` |
| 1 | styles.css | fixed | `.main` |
| 1 | styles.css | - | `.ist-poll-opt span, .ist-poll-opt small` |
| 1 | theme.css | - | `body #landing-screen > :not(.portada-foto)` |
| 1 | theme.css | - | `.ss-lightbox-x` |
| 2 | styles.css | - | `.gn` |
| 2 | styles.css | - | `.gb` |
| 2 | styles.css | - | `.me-foot` |
| 2 | styles.css | - | `.pre-overlay-form` |
| 2 | styles.css | - | `.ss-ctile-name` |
| 2 | theme.css | - | `#ui #dock.ss-hud-dock > button.mag, #ui .ss-fan-item.mag` |
| 3 | theme.css | - | `#lobby-wrap .ss-campana` |
| 3 | theme.css | - | `.ss-ctile .ss-ctile-soc` |
| 3 | theme.css | - | `:root:not(#a#b#c) #room-root #ss-workspace:not(.has-screen).mode-solo .ss-ctile.is-pip` |
| 4 | styles.css | fixed | `.stage-mood` |
| 4 | styles.css | - | `.ss-carousel-dots` |
| 4 | theme.css | fixed | `.ss-carousel-dots` |
| 5 | styles.css | fixed | `.deck` |
| 5 | styles.css | fixed | `.ss-workspace` |
| 6 | styles.css | - | `.ss-stage-hud` |
| 6 | theme.css | - | `.ss-urg` |
| 7 | styles.css | - | `.ss-stage-emitter-bar` |
| 8 | styles.css | - | `.ss-audio-unlock` |
| 10 | styles.css | fixed | `.who` |
| 10 | styles.css | fixed | `.sats` |
| 12 | styles.css | fixed | `.grid-dots` |
| 14 | styles.css | fixed | `.me` |
| 15 | styles.css | fixed | `.pill` |
| 15 | styles.css | fixed | `#interactive-stage` |
| 16 | styles.css | fixed | `.cam-bar` |
| 18 | styles.css | fixed | `#empty` |
| 19 | styles.css | fixed | `.glow` |
| 20 | styles.css | fixed | `.ui` |
| 20 | styles.css | fixed | `.top` |
| 20 | styles.css | fixed | `.ctl` |
| 20 | styles.css | fixed | `.sw` |
| 22 | styles.css | fixed | `.restore-bars-btn` |
| 25 | styles.css | fixed | `#wait` |
| 25 | styles.css | fixed | `#room-reactions` |
| 26 | styles.css | fixed | `.chat-toast` |
| 28 | styles.css | fixed | `#note` |
| 28 | styles.css | fixed | `#back-shield` |
| 29 | styles.css | fixed | `.back-pill` |
| 30 | styles.css | fixed | `#tour` |
| 30 | styles.css | fixed | `#chatp` |
| 30 | styles.css | fixed | `#studio-hud` |
| 30 | theme.css | - | `#landing-screen #ss-lang` |
| 32 | styles.css | fixed | `.tr-back-float` |
| 32 | styles.css | fixed | `.tr-exit-float` |
| 35 | styles.css | fixed | `.end` |
| 41 | styles.css | fixed | `.veil` |
| 42 | styles.css | fixed | `.sheet, .pk` |
| 45 | styles.css | fixed | `.btn-superkey.floating` |
| 48 | styles.css | fixed | `.toast` |
| 52 | styles.css | - | `.vw-bar` |
| 55 | styles.css | - | `.rm-banner` |
| 55 | theme.css | fixed | `#ss-peekchat` |
| 60 | styles.css | fixed | `.live-subtitles-bar` |
| 60 | theme.css | - | `body #chatp:not(.is-embedded)` |
| 64 | theme.css | fixed | `#skb .skb-orb` |
| 66 | theme.css | - | `#ui .ss-fan` |
| 66 | theme.css | fixed | `.ss-hint` |
| 68 | theme.css | fixed | `#skb .skb-panel` |
| 69 | theme.css | fixed | `#skb .skb-badge` |
| 70 | styles.css | - | `#ctl-bar` |
| 85 | styles.css | fixed | `.heartbeat-vignette` |
| 90 | theme.css | fixed | `#sound-test` |
| 100 | styles.css | fixed | `.sk-sheet` |
| 200 | theme.css | fixed | `:root body .sheet.sheet.admin-sheet` |
| 99999 | theme.css | fixed | `.ss-shot` |
| 99999 | theme.css | fixed | `#ss-msg-banner` |
| 100000 | theme.css | fixed | `body .sc` |
| 100000 | theme.css | fixed | `.ss-lightbox` |
| 2147482000 | theme.css | fixed | `.ss-pause` |
| 2147483000 | styles.css | fixed | `.ss-update-banner` |
| 2147483000 | theme.css | fixed | `.ss-confirm` |
| 2147483000 | theme.css | fixed | `.ss-camask` |
| 2147483001 | styles.css | fixed | `#ss-miplan` |

## Siguiente paso

Con este mapa, el paso 2 (bajar `!important`) se hace por componente: primero las barras y el chat, después los paneles, y al final los diálogos. Cada cambio se prueba en celular antes de seguir.

## Paso 2 (rama `capas-barras-chat`)

- Hecho: el chat (`#chatp`, regla en `theme.css`) baja de 60 a 30. Sigue encima de las barras (20), así que se comporta igual; los mensajes sobre el video (55) y el panel de KI (68) ya están arriba y se ocultan cuando el chat está abierto.
- Pendiente, sin cambiar: barras `.ui`, `.top` y `.ctl` siguen en 20 porque bajarlas a 10 toca elementos en niveles 12 a 19 que no he revisado; se hace después de probar en celular.

## Revisión de barras (paso 2, continuación)

Antes de bajar `.ui`, `.top` y `.ctl` de 20 a 10 se revisaron los niveles 10 a 19. Hay elementos que caerían encima de las barras si se bajan: `.cam-bar` (16, controles del modo cámara), `.pill` (15), `#interactive-stage` (15), `.me` (14), `#empty` (18) y `.glow` (19). Algunos viven en pantallas que no son la sala, pero no lo puedo confirmar sin probar. Decisión: las barras se quedan en 20 por ahora y la escala se ajusta a lo que hay: 20 barras, 30 paneles, 42 hojas, 55-68 avisos, 100 diálogos.

## Paso 3 (rama `unificar-ui-10.59`, sin publicar)

Capas de avisos y diálogos llevadas a la escala de 5 niveles. Sin tocar barras (20) ni paneles.

- Diálogos y bloqueos dentro del nivel 100, con número propio para que nunca empaten (el mayor queda arriba): `.sc` 100 (base), `.ss-shot` 101, `.ss-lightbox` 102, `.ss-update-banner` 103, `.ss-confirm` 104, `.ss-pause` 105, `.ss-camask` 106, `#ss-miplan` 107.
- Aviso rápido `#ss-msg-banner` a 60 (nivel de avisos), antes 99999.
- Hoja de KI (`.sk-sheet`) pasa de 100 a 42, con las demás hojas. Es un panel inferior, no un diálogo; quedaba empatada con `.sc`.
- Pendiente: `body .sheet.admin-sheet` sigue en 200 (debería ir a 42 con las hojas) y las barras `.ui`, `.top`, `.ctl` siguen en 20 hasta probar en celular.
