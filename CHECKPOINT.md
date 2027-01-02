# CHECKPOINT spaceSUITE

## LEER PRIMERO: resumen al 31 dic 2026

### RELEVO 2 ene 2027 (10.59, SIN PUBLICAR, falta "publica"; en vivo sigue 10.58: `19f012c`)
- Rama `arreglos-nombre-transmitir-sala`. (1) El nombre que quedaba bajo la fila de vistas sube solo (`js/dock-space.js`). (2) Transmitir/Pantalla queda solo en la barra de abajo, se quitó de la fila de vistas (`room-ui.js`). (3) En Sala, texto bajo Escenario, Reportar y Sacar; la X cambia por icono de persona (`sheets.js`, `icons.js`, `theme.css`).
- Probado con dos celulares simulados en vertical, Cuadrícula. Falta celular real, horizontal y otras vistas.

### RELEVO 2 ene 2027 (10.58, EN VIVO, el dueño dijo "publica"; volver a 10.57: `83a1927`)
- Unión de `fix-camaras-capas` (sobre capas-destacado) con main 10.57. Incluye: aviso rojo "not_found_track_error" ya no se muestra (el motor reintenta solo; `js/rtc.js`); nombre de la persona sobre la barra de botones en Cuadrícula y Completa (`theme.css`); KI en el chat con pulsación, luz y confirmaciones (de `ki-10.57`); paso de capas (chat a nivel de paneles, fila de vistas con desliz, Destacado/Completa/Carrusel a todo el ancho).
- Conflictos resueltos en `theme.css` conservando ambos lados (10.57 de main y capas).
- Falta probar en 2 celulares: cambiar de vista con otro participante, nombre visible en Cuadrícula/Completa, botón KI y confirmaciones.
- Ramas de trabajo ya cubiertas: `capas-*`, `ki-10.57`, `fix-camaras-capas`. No unir `ki-10.57` de nuevo.

### RELEVO 2 ene 2027 (10.57, EN VIVO, el dueño dijo "Publica"; volver a 10.56: `79c299c`)
- Rama `fix-destacado-pip` sobre main 79c299c. Causa de la franja en Destacado (y de Completa/Carrusel mal): `index.html` obliga a `.ss-ctile` a relative, 100% y flex con `!important`; las vistas nuevas no lo vencían. Corregido en `theme.css`. La ventana flotante automática ya no usa la cámara propia y se cierra al regresar (`room-ui.js`).
- Medido en navegador simulado (412x915 y 915x412), sin celular real.
- OJO: las ramas `ki-10.57`, `capas-*` no están en main y usan la misma versión 10.57; al publicarlas, renumerar.

### RELEVO 2 ene 2027 (10.56, SIN PUBLICAR, falta "publica")
- Rama `pin-10.56` (sobre `carrusel-10.55`): doble toque en una persona (en cualquier cuadrícula, no en ti) la fija: una sola en grande, dos o más en cuadrícula de 2 columnas, con tú en la esquinita; máximo 4 fijadas (la quinta suelta la más antigua). Otro doble toque la suelta; cuando no queda ninguna, vuelve al modo anterior. Cambiar de vista las suelta todas. `room-ui.js` (`_togglePin`). Sin probar en celular; cuidar que el doble toque no choque con el toque de botones.
- Rama `carrusel-10.55`: nuevo modo Carrusel (una cámara a pantalla completa, puntos abajo, deslizar cambia de cámara; el deslizar de cambiar de vista queda solo para los demás modos). `room-view.js`, `room-ui.js` (`_stepCarousel`, `_renderCarouselDots`), `theme.css`. Filas se conserva. Volver a 10.54: `9f18a36`.
- Sin probar en celular.

### RELEVO 2 ene 2027 (10.53)
- En vivo: 10.53 en `main` (el dueño dijo "Publica"). Volver a 10.52: `c77eabd`.
- Vistas: Destacado sin cuadros tapados, Panorama en franjas al estar vertical, Cuadrícula sin hueco (`room-ui.js`, `theme.css`).
- Al registrarse: permiso de ubicación (o ciudad / código postal). Se guarda ciudad, estado y país; las coordenadas van a BigDataCloud y no se guardan. El panel lo muestra por cuenta (`js/zone-ask.js`, `user_zones`). Términos y privacidad al día.
- Mis redes (X, Telegram, WhatsApp): al registrarse, antes de entrar y en Cuenta; iconos sobre el video. WhatsApp empieza apagado (`js/socials.js`, `user_socials`). NEXO se agrega cuando tenga enlace de perfil.
- Corregido: `/api/auth/zone`, `/api/admin/usage` y `/api/admin/launch-mail` no estaban conectados en `workers/app.ts` (en vivo daban error).
- Pendiente: prueba en celular; sala 30+ con modo de prueba; modo Soporte; correos automáticos; KI guardar y grabar; chat solo abajo; modos de vista nuevos.
- 10.54 (fusión, el dueño dijo "Publica"): sobre 10.53 de main. Cuadrícula con cámaras llenando la pantalla (sin el cuadro que se estira); Panorama en vertical conserva sus franjas. Volver a 10.53: `b8c8da8`. Cámaras sin recorte con acomodo automático (captura 960x720), vistas Completa y Orador (Panorama pasa a Filas), horizontal esconde barras a los 4 s, mensajes sobre el video con respuesta rápida, dictado sin repetidos y con reintento. Montado sobre 10.52. Volver a 10.52: `c77eabd`.
- Probado: sintaxis y medidas simuladas. Falta celular real.

### RELEVO 2 ene 2027 (01:27)
- 10.52 EN VIVO en main (el dueño dijo "Publica"):  el nombre visible SUPER KEY pasa a KI (textos, botones, bienvenida y el asistente en `functions/api/gemini/super-key.ts`). Los identificadores internos (`superKey…`, `SUPER_KEY`) no cambian. Pendiente: confirmar que el botón KI se ve en la sala y en la entrada (el dueño no lo veía).
- Pendiente: chat solo abajo (ver captura); modos de vista nuevos (falta texto del otro chat).

### RELEVO 2 ene 2027 (01:18)
- En vivo: 10.51 en `main` (dueño dijo "publica con cuidado"). Volver a 10.50: `83a3483`.
- 10.51 (rama `ronda-11-pendientes`): (1) "Elegido" en el panel de cuenta sin fondo aplastado, solo línea azul (`theme.css`); (2) ventana flotante que se abre sola al salir de la app si el navegador lo permite (`room-ui.js`, `_pipTarget()` y `visibilitychange`); (3) chat sin desenfocar la cámara (`theme.css`, `#chatp`); (4) filtros de cámara con miniaturas redondas con vista real, repintadas cada 10 cuadros (`chat-camera.js`, `theme.css`).
- Pendiente: que el chat quede solo abajo (hoy en pantalla pequeña sigue arriba con `top: 80px`; confirmar en celular); los modos de vista nuevos del otro chat (falta ese texto).
- Sin probar en celular. Lint y sintaxis solamente.

### RELEVO 1 ene 2027 (21:52)
- En vivo: 10.50 en `main`. Volver a 10.49: `698dc41`.
- **10.50 (el dueño dijo "publicar"): Cuenta ya no se repite en la barra de ajustes (se abre desde el icono de perfil de arriba); botón Pantalla junto a los modos de vista.** Probado con lint; falta probar en celular.
- Pendiente de decidir, sin empezar: el de "elegido (Libre, Cuenta)" sin fondo aplastado, ventana flotante automática al salir, chat solo abajo, miniaturas redondas en filtros de cámara.
- `pendientes`: lo gratis ya estaba en main; el video de 19 y el audio-only se quedan fuera (cuestan). `prueba-previews`: revisar imágenes promocionales antes de subir.
- Nota: rama de trabajo `ui-ronda-10.50` publicada en GitHub; se puede borrar.

### RELEVO 1 ene 2027 (revisión de 10.45 a 10.48)
- En vivo: 10.49 en `main`. Volver a 10.48: `43ec6ae`.
- **10.49 (el dueño pidió revisar y publicar): correcciones.** (1) La clave de 8 h ya caducada se renueva al volver el anfitrión y no se comparte vencida. (2) La clave temporal no queda guardada como clave fija. (3) El dueño vuelve como anfitrión también en salas con código distinto a Mi SUITE. (4) "Nueva clave" actualiza el panel; sin plan vigente se oculta. (5) Ventana flotante: usa pantalla, quien habla u otra cámara, y se cierra al salir.
- Probado: lint y simulación del Durable Object con base en memoria (roles, claves, caducidad, que el invitado no reciba claves) y pantallas a 360 px. Falta celular real.
- `dev-server` / `local-ws-hub.ts` y `api/room/[code].ts` no tienen estos cambios; en Cloudflare solo se usa el Durable Object.

### RELEVO 1 ene 2027 (14:31)
- En vivo: 10.48 en `main`. Volver a 10.47: `d4da063`.
- **10.48 (el dueño dijo "pública"): el dueño que vuelve a su sala entra como anfitrión.** Antes, al tocar "Volver a entrar a esta sala" después de cerrar, el dueño caía en "Esperando a que el anfitrión te deje entrar". Ahora `RoomDurableObject.ts` reconoce al dueño por su cuenta (`ownerJoin`) cuando la sala no tiene anfitrión.
- Falta probar en celular: cerrar sala, "Volver a entrar a esta sala" y entrar directo como anfitrión.

### RELEVO 1 ene 2027 (14:24)
- En vivo: 10.47 en `main`. Volver a 10.46: `b9e9023`.
- **10.47 (el dueño dijo "publicar"): la clave de la cuenta ya no viaja a los invitados.** `publicMeta` en `RoomDurableObject.ts` quita `pass` y `guestPass` de `room:joined`, `room:state` y `emitter:granted`. Solo el anfitrión recibe su clave temporal (`room:key`). En `room-ui.js`, `_invitePass()` decide qué clave va en el enlace: la temporal; si no, el anfitrión usa la suya; un invitado usa solo la clave con que entró.
- La clave de la cuenta sigue sirviendo para entrar (enlaces ya compartidos). No se cambió.
- Falta probar en 2 celulares: que el anfitrión comparta bien, que un invitado con cuenta no vea su clave en el enlace, y que la sala siga funcionando.

### RELEVO 1 ene 2027 (14:18)
- En vivo: 10.46 en `main`. Volver a 10.45: `fd1c4b7`.
- **10.46 (el dueño dijo "publicar"): ventana flotante (PiP) y traducción.** Botón "Ventana flotante" en Ajustes de la sala > Sala: abre el video principal en PiP (solo el principal, no cada cuadro). Textos nuevos de 10.33 a 10.45 traducidos al inglés en `js/i18n-en.js`.
- Falta probar en celular: PiP en Android y iPhone; textos en inglés; y de 10.45, clave temporal (enlace nuevo, caducidad a las 8 h, "Nueva clave").
- Fase 3 pendiente: cerrar lo de códigos que expiran (prueba); después queda nada más de la lista.

### RELEVO 1 ene 2027 (14:10)
- En vivo: 10.45 en `main`. Volver a 10.44: `f5f3c35`. Fase 3 empezó con tres piezas.
- **10.45 (el dueño dijo "PUBLICAR"): clave temporal de invitación.** Cada sala de un anfitrión con plan tiene una clave que caduca a las 8 h; si caduca, los invitados ven "La clave de esta sala caducó". "Nueva clave" en Ajustes de la sala (solo con plan); cada cambio queda en la bitácora. La clave de la cuenta (Mi SUITE) sigue sirviendo para enlaces ya compartidos. Servidor: `RoomDurableObject.ts` (`newGuestPass`, `room:key`, `newGuestPass` en host:action). Cliente: `rtc.js`, `room-ui.js`, `sheets.js`.
- **10.45: comparativa de planes** en la pantalla de planes (tabla: personas, duración, precio).
- Falta probar en 2 celulares: que el enlace nuevo entre, que caduque a las 8 h y que "Nueva clave" funcione. Textos nuevos solo en español.
- Pendiente: la clave de la cuenta viaja en `room:joined` a todos los presentes (ya existía; decidir si se corrige).
- Fase 3 sigue: PiP, códigos que expiran (falta cerrar con la prueba), traducción.

### RELEVO 1 ene 2027 (13:50)
- En vivo: 10.44 en `main` (Cloudflare OK). Volver a 10.41: `94e9fdd`. Fases 1 y 2 hechas.
- El dueño escribe en español; respuestas cortas. Es para todos los dispositivos. Publicar solo cuando él diga "publica".
- Falta comprobar en celular y computadora: borde en quien habla; modos de vista se ocultan y regresan; chat no tapa video (y teclado en celular); Admin en Cuenta > Administrador, correos tapados; "Sala" en vez de "Suite".
- Fase 3 (sin empezar): PiP, comparativa de planes, códigos que expiran, traducción.
- Fecha límite 29 ene: crear en Cloudflare `CLIP_ONE_REG` $109, `CLIP_X_REG` $159, `CLIP_DELUXE_REG` $229. Revisar `GEMINI_API_KEY`.

**10.44 (1 ene, el dueño dijo "publica"; incluye 10.42 y 10.43; volver atrás: `94e9fdd`): nombres y azul.** "Sala" = la reunión; "Suite" = marca y planes. Un solo azul fuerte (#1F3FD1) en theme.css. No se tocaron términos, privacidad, MEN ni el correo de lanzamiento.

**10.43 (publicada con la 10.44) (1 ene): Admin en vista propia.** Sale de las pestañas de la sala; entra desde Cuenta > Administrador, a pantalla completa. Probado en navegador simulado con datos falsos. Fase 2 pendiente: colores y nombres.

**10.42 (publicada con la 10.44) (1 ene): el chat ya no tapa el video** (columna al lado desde 700px; en celular video arriba, salvo al escribir). Probado en navegador simulado (celular, tableta, PC); falta dispositivos reales y teclado. Fase 2 pendiente: Admin en vista aparte, colores y nombres.

**10.41 (1 ene, el dueño dijo "publican"; volver atrás: `e691d15`). La app es para todos los dispositivos, no solo celular. En computadora los modos regresan con mouse o teclado: modos de vista se ocultan a los 4 s (las barras siguen fijas) y correos tapados en el panel Admin** (completos al abrir la cuenta, en confirmaciones y en el CSV). MEN no se tocó. Falta probar en celular.

**10.40 (1 ene, el dueño dijo "Pública"; volver atrás: `07f55dc`): marco verde en quien habla.** `audioLevels()` en `sfu-engine.js`, revisión cada 250 ms en `js/rtc.js`; quien habla entra a los 20 cuadros y tiene prioridad de video. No marca tu propio cuadro. Solo detecta a quienes se están bajando (máx. 19 audios). Falta probar en 2 celulares.

**10.39 ya está publicada** (el dueño lo confirmó el 1 ene); las notas de abajo que dicen "SIN publicar" en 10.37-10.39 están atrasadas.

**10.39 en rama `codigo-muerto`, SIN publicar (1 ene): quitado el código muerto.** Se quitaron funciones, constantes y utilidades que ningún archivo usa (icons, identity, rtc, firebase-client, store, auth), iconos sin uso y imports sin uso. Sin cambio de comportamiento. No se tocó `src/db/schema.ts` (definiciones de tablas de la base; aunque no se referencien por nombre, no se quitan sin revisar las migraciones). Pendiente: CSS sin uso. Lint pasa. Volver atrás: `c0ac113` (10.37) o la rama `quitar-latido-1a1` (10.38). Falta: publicar con "publica".

**10.38 en rama `quitar-latido-1a1`, SIN publicar (1 ene): quitado el botón Latido 1:1.** Se quitó su envío (la opción ya no estaba en ningún botón), y el icono sin uso. Se queda recibir los latidos de otras personas, para no romper a quien tenga la versión anterior. Lint pasa. Volver atrás: `c0ac113` (10.37). Falta: publicar con "publica".

**10.37 en rama `quitar-tienda`, SIN publicar (1 ene): quitada la Mini Tienda de Recompensas.** Sin sección de tienda, sin saldo de Latidos ni canjes, sin perks activos (`identity.js`, `sheets.js`, `lobby.js`, `room-ui.js`, CSS de tienda). La prueba de compartir ya no suma Latidos. Se quedó: el botón Latido 1:1 (reacción, no usa saldo). Lint pasa. Volver atrás: `952b252` (10.36). Falta: publicar con "publica".

**10.36 (1 ene, el dueño dijo "PUBLICAR"; volver atrás: `0fff837`): limpieza.** Quitada la carpeta `parches-10.23/` (ya aplicada) y 6 reglas de CSS de Latidos sin uso en `styles.css`. Sin cambio de comportamiento. Pendiente: código de Latidos en JS (`identity.js`, `lobby.js`, `room-ui.js`, `sheets.js`), que sí se usa en la tienda y el botón 1:1; CSS duplicado entre `theme.css` y `styles.css`.
En otro chat, empezar por esta sección. Lo de abajo es el historial.

**10.35 (1 ene, el dueño dijo "Publica"; volver atrás: `ac234f1`): código por correo, Telegram, Facebook y Microsoft.** El código por correo usa el `email-code.ts` que ya estaba (faltaba conectarlo y poner el botón). Cada botón aparece solo si está configurado: `BREVO_API_KEY` + `MAIL_FROM`; `TELEGRAM_CLIENT_ID` + `TELEGRAM_CLIENT_SECRET`; `LOGIN_EXTRA=facebook,microsoft` (además activar cada uno en Firebase). Telegram/Facebook/Microsoft crean cuenta aparte, sin correo. La cuenta administradora no entra con código. Probado simulado; falta servicios reales y celular.

**10.34 (31 dic, el dueño dijo "Pública"): aviso de sala opcional.** En "Antes de entrar", el anfitrión tiene el interruptor "Avisar a quienes ya estuvieron" (encendido cada vez). Apagado, no se manda "La sala se abrió"; los demás avisos no cambian. La invitación de lanzamiento ahora dice que Suite One gratis es hasta 4 personas, 20 minutos por sala. Volver atrás: `7a9aef0` (10.33). Probado con lint y navegador local (el interruptor aparece solo al dueño y manda `notifyOpen: false`); falta probar en 2 celulares que el aviso no llegue.

**10.33 (31 dic, el dueño dijo "Okay hazlo" y luego "publica"): aviso de la próxima reunión.** En la pantalla principal aparece la reunión programada de las próximas 24 h (o que empezó hace menos de 15 min), con botón Entrar. Todo sale del teléfono. Volver atrás: `f6da84f` (10.32). Falta probar en celular: programar una reunión para dentro de unos minutos.

**10.32 (31 dic, el dueño dijo "publicar"): contexto en salas.** Pistas discretas bajo los botones de la entrada. Al terminar una sala: "Volver a entrar a esta sala" y "Compartir esta sala" usan el código y la clave de esa sala. "Programar": reuniones guardadas en el teléfono (sin servidor hasta que alguien entra), con Entrar, Copiar para mandar y Quitar. Falta: recordatorio automático (decidir costo) y probar en celular. Volver atrás: `56be16a` (10.31).

**10.31 (31 dic, el dueño dijo "publicar"): código único.** Unirse con código: un solo campo de código; la clave va detrás de "Tengo clave". Mi SUITE copia solo el código. Formato real del código: 6 letras o números. Volver atrás: `1ecac3b` (10.30). Falta probar en celular.

**10.30 (31 dic, el dueño dijo "Publica"): SUPER KEY en la entrada.** Un solo botón SUPER KEY en la pantalla de unirse con código, con la S blanca. Se quitó la tarjeta SUPER KEY de Mi SUITE. Volver atrás: `933098c` (10.29). Falta probar en celular.

**super-key-10.29, PUBLICADA en main (31 dic, el dueño dijo "Pública"). Versión 10.29.** SUPER KEY sale de la burbuja flotante y va a la barra inferior con la S blanca, junto a Chat. Al abrir el panel de inicio hay un saludo corto. Si no hay `GEMINI_API_KEY`, el mensaje ya no menciona el nombre viejo ni promete nada. Falta: revisar en Cloudflare que la clave exista (sin ella "Preguntar" no responde). Falta probar en celular que la barra quepa en pantallas chicas. Volver atrás: `0bffd4c` (10.28).

**10.28 (31 dic, el dueño dijo "Publicar"): invitación de lanzamiento.** Sección en Admin > Cuentas: cuenta cuántas cuentas sin plan recibirán el correo, botón "Enviarme prueba" y botón "Enviar invitación de lanzamiento a usuarios sin plan" con doble confirmación. Envía en lotes de 20 desde el panel (1 s entre lotes) y muestra resumen de enviados y errores. Servidor: `functions/api/admin/launch-mail.ts` y `functions/_shared/launch-mail.ts` (plantilla oscura, dorado, sin neón). Sale por Brevo igual que el código de acceso. Sin variables nuevas. Sin botón de WhatsApp: el dueño no quiere que le escriban a su número. Lista = cuentas sin pase vigente, sin admins, sin bloqueadas y sin la cuenta que envía (incluye cuentas sin verificar). Volver atrás: `ac62dc8` (10.27). Sin probar en vivo: falta prueba de correo y de envío real.

**10.27 en rama `mejoras-10.27`, SIN publicar.** 10.26 ya está publicada (`16397a2`). Menú de la sala sin nombres encimados, aviso de mensaje visible dentro de la app, campana en el chat, tocar el aviso abre el chat, mapa con estilo oscuro. Probado solo simulado. Pendiente por decidir: chat flotante. Volver atrás: `16397a2`.

**10.26 en rama `fallas-10.26`, SIN publicar.** Sobre 10.25 (`af84174`): avisos de mensajes con la app cerrada, atrás, video en grande, mapa de "Enviar mi ubicación" dentro de la app, deslizar para responder ya no cierra el chat. Probado solo simulado. La rama `fallas-y-panel` NO se publica: su panel choca con 10.23-10.25 y usa ciudad por IP, que el aviso actual niega. Volver atrás: `af84174`.

**10.25 (31 dic, el dueño dijo "publicar con aviso"): nombres en cada sala.** El panel muestra quién está dentro de cada sala abierta; el aviso de privacidad ya lo dice. Probado con datos de ejemplo y lint; falta probar con 2 personas. Volver atrás: `730cc87` (10.24).

**10.24 (31 dic, el dueño dijo "Publicar"): en línea ahora y mapa por zona.** Panel Admin: lista de cuentas en sala ahora (sesiones abiertas de la 10.23); mapa por zona = conteo de cuentas que eligieron estado y municipio, nunca con menos de 3. Cuenta: "Mi zona (opcional)", apagada por defecto, con "Borrar". Tabla `user_zones` aparte de `users`. NO hay ubicación del teléfono ni IP. Probado con base simulada y lint; falta celular y revisión de abogado antes de MEN (MEN no tiene zona). Para publicar: decir "Publicar". Volver atrás: `55ef66f` (10.23).

**10.23 (31 dic, el dueño dijo "Publicar"): consumo en el panel de Administrador.** Tarjeta "Consumo del mes (estimado)" en Resumen: GB del mes contra 1,000 GB gratis (semáforo), tabla por plan y por cuenta. Cada sala guarda por cuenta la hora de entrada y salida (tabla `usage_sessions`); sesión sin cerrar cuenta máximo 4 h; estimado con 300 kbps por persona vista. **No hay ubicación de nadie**: el aviso dice que solo se comparte cuando se toca "Enviar mi ubicación". Probado con simulación de la base (SQLite en memoria) y lint; falta celular y revisar la tarjeta con la cuenta admin. Volver atrás: `0391431` (10.22).

**10.22 (31 dic, el dueño dijo "Publica"): paneles.** Pestañas del perfil en dos filas, ícono de cámara visible, filtros de Cuentas completos, anfitrión y SUPER KEY ya no se abren juntos, color solo con significado (verde, ámbar, rojo). Probado en simulador; falta celular. Volver atrás: `2719ad4` (10.21). La sección de abajo describe el estado hasta 10.21.

**Estado:** versión 10.21 en `main` (código `02fc233`), Cloudflare terminó bien. App aparte de NEXO.
Web: https://spacesuite.spacesuite.workers.dev · HTML/JS sin framework, Worker (`workers/app.ts`), Durable Object, D1, Cloudflare Calls.

**Hecho el 30 y 31 dic**
- 10.19: "Mi plan", candado de 10 min contra plan doble, correo "Plan activo" con pasos, aviso de versión más visible.
- 10.20: esos textos en inglés (el correo sigue solo en español).
- 10.21: el aviso de plan solo se abre sobre el inicio.

**Comprobado (sin celular):** `npm run lint`; versiones y enlaces entre archivos; candado y suma de días con base de prueba; "Mi plan" en navegador simulado.

**Sin comprobar:** web real y `/version.json`; celular; salas, video, chat; cuentas con Google; cobro; panel Administrador; MEN.

**Pendiente**
- Hacer la prueba de 2 celulares (abajo).
- Confirmar el plan de Aaron.
- Antes del 29 ene 2027: crear en Cloudflare `CLIP_ONE_REG` ($109), `CLIP_X_REG` ($159), `CLIP_DELUXE_REG` ($229). `CLIP_ONE`, `CLIP_X`, `CLIP_DELUXE` no se tocan.
- MEN: ver sus notas abajo (enlaces Clip y acceso con Google).
- Por decidir: un pase One comprado con Deluxe vigente da un día de Deluxe (hoy es a propósito).

**Volver atrás:** `7731855` (10.20), `3d292ec` (10.19), `1971676` (10.18).

**Reglas:** directo, sin jerga. Publicar solo si el dueño lo dice. Decir claro lo que no se pudo comprobar.

### Prueba de 2 celulares (5 minutos)
A = tu celular. B = otro, con otra cuenta de Google.
1. En ambos: "Actualizar app" y ver 10.21.
2. A entra y crea la sala. B entra con el enlace. A lo admite si se lo pide.
3. Cámara y micrófono: que se vean y se oigan los dos.
4. Chat: un mensaje y una foto en cada sentido.
5. B bloquea la pantalla 30 segundos y vuelve: que regresen video y audio.
6. Panel: dar plan One a la cuenta B (si no es principal ni tiene plan). En B debe salir "Mi plan" al volver al inicio.
7. Dar el plan otra vez: debe pedir confirmación; cancelar. Luego quitarle el plan de prueba.

## 10.18 (30 dic) - publicada en `main` con permiso del dueño ("Publica"). Volver atrás: `db9d856` (10.17)
- Historial de salas (tabla room_log, cuenta/personas/máximo; cuenta desde que se publica), insignias de plan, buscador y filtros, botones con nombre, correos, bloquear/eliminar cuenta, descarga CSV. Aviso de privacidad actualizado. Probado local y en simulador; falta celular real.

## 10.17 (30 dic) - publicada en `main` con permiso del dueño ("Publica"): panel Administrador nuevo
- Cinco pestañas (Resumen, Salas, Cuentas, Reportes, Ajustes); Cuentas muestra pase y días, con botones One/X/Deluxe/Quitar. Probado con datos de ejemplo en simulador; falta celular real. Volver atrás: `932f849` (10.16).

## 10.16 Admin y barra (con permiso del dueño "Publica"). Volver atrás: 5346f51
- Pestaña Admin con escudo (solo admin), corona para anfitrión, sin botón Ajustes abajo (se entra por la foto), vistas en pastilla y reacciones aparte. Falta celular. Subir versión al publicar.

## 10.15 (29 dic) - publicada en `main` con permiso del dueño ("Publica"): une `orden-10.13` con la 10.14
- Falta probar sala y panel nuevo en celular con 2 personas. Falta CLIP_MEN_7 en Cloudflare (no salía en la captura de las 23:35).
- Volver atrás: `e127ad2` (10.14).

## 10.14 (29 dic) - publicada con permiso del dueño ("Corrige"): imagen al compartir MEN
- La dirección real es https://spacesuite.spacesuite.workers.dev (no pages.dev). Volver atrás: `69cc55c` (10.13).

## 10.13 (29 dic) - publicada en `main` con permiso del dueño ("Publica"): portal MEN
- Volver atrás: `00cc7e5` (10.12). Falta probar el acceso con Google de MEN en celular real.
- Cuentas de MEN aparte (POST /api/men/login, sesión `men_cuenta`); el panel del dueño sigue con SpaceSuite.
- Menú Explorar/Mi cuenta/Ayuda, buscador, favoritos, compartir. Falta probar Google en celular real.
- Registro pide fecha de nacimiento; semáforo automático (edad, repetidos). Panel con pestañas, estadísticas reales y enlaces de pago editables. Videos y reseñas: pendientes.
## Orden y limpieza (rama `orden-10.13`), incluido en 10.15
- Sobre `main` 00cc7e5 (10.12). Volver atrás: `00cc7e5`.
- Sala: un solo panel con pestañas de icono (Cuenta, Pantalla, Sala, Anfitrión, Chat, App); arriba queda solo el perfil; "Avisos" pasó a App; abajo "Sala" ahora es "Ajustes".
- Inicio: sin repetidos (campana chica, nombre abre la cuenta, SUPER KEY en la fila, pie de iconos). Portada: Compartir y Cerrar sesión solo en el menú de 3 líneas.
- Quitadas las hojas sin botón (`view`, `mod`), unida `limpieza-css` y la renovación semanal de MEN (aparece solo con `CLIP_MEN_AUTO`).
- Probado solo simulado, con 1 persona. Falta celular real y 2 personas.

## Renovación semanal en MEN (29 dic) - incluida en 10.15
- Al vencer, el modelo puede activar $259 cada semana con un Link de Pago recurrente de Clip (`CLIP_MEN_AUTO`; sin la variable no aparece). El dueño confirma cada cobro en el panel y cancela en Clip cuando se le avisa. Probado solo simulado. Volver atrás: `2277e10` (10.11).

## 10.12 (29 dic) - publicada en `main` con permiso del dueño ("PUBLICAR"): menú de la portada
- Sobre `main` 2277e10 (10.11). Para volver atrás: `2277e10`.
- `js/menu.js` (nuevo): 3 líneas arriba a la izquierda; se cierra con X, tocando fuera, deslizando o con atrás. `app.js`, `js/lobby.js`, textos en inglés, versión y sw v1012.
- Probado en simulador; falta celular real.

## 10.11 (29 dic) - publicada en `main` con permiso del dueño ("Publica"): invitaciones en MEN
- Invitado nuevo que paga 7 días o más: quien invitó +7 días (máx. 4 cada 30 días), invitado +3. La prueba de $1 no cuenta. Probado solo simulado. Volver atrás: `df797e1` (10.10).
- Tarjeta: el enlace único de Clip no la guarda. Propuesta: plan recurrente de Clip (Link de Pago recurrente, semanal $259) opcional al vencer; pendiente de que el dueño decida.

## 10.10 (29 dic) - corrige el logo gigante en la lista de MEN
- El estilo de las fotos también agrandaba el logo. Volver atrás: `2799b82` (10.9).

## 10.9 (29 dic) - publicada en `main` con permiso del dueño ("Publicar"): logo nuevo de MEN
- Logo en `/men/` e imagen al compartir el enlace. Volver atrás: `17089e6` (10.8).

## 10.8 (29 dic) - publicada en `main` con permiso del dueño ("PUBLICAR"). Volver atrás: `952e02f`. precios MEN y prueba de $1
- Precios 7/14/28 días: $259/$399/$599. Prueba: $1 por 1 semana, una vez por cuenta y número (`men_trials`).
- Enlaces Clip en Cloudflare: CLIP_MEN_PRUEBA, CLIP_MEN_7, CLIP_MEN_14, CLIP_MEN_28.
- Sin cobro automático. Programa de referidos: propuesto, sin construir.

## 10.7 (29 dic) - publicada en `main` con permiso del dueño ("Publicar 10.7"): registro real de modelos en MEN
- Sobre `main` ff01777 (10.6, chat con cámara). Volver atrás: `ff01777`.
- Archivos: `functions/api/men.ts`, `js/men.js`, `men/index.html`, `workers/app.ts`, `dev-server.mjs`, `js/sheets.js` (botón Perfiles MEN), privacidad, términos, versión y sw v107.
- Vista de perfil: galería deslizable, foto ampliada, botón fijo de WhatsApp; regresar cierra.
- Flujo: cuenta de Google, registro + identificación y selfie (D1, solo `ADMIN_EMAIL`), código por WhatsApp que manda el dueño desde el panel, aprobar, pago Clip, "Ya pagó", vence solo. Reporte "parece menor" pausa el perfil al instante.
- Probado en local con navegador simulado (registro a baja completa). Falta celular real.
- Responsable y domicilio ya en el aviso de privacidad (29 dic). Pendiente: que un abogado revise el consentimiento de datos sensibles. Crear CLIP_MEN_7, CLIP_MEN_14, CLIP_MEN_28. Precios confirmados en 10.8.

## RELEVO VIGENTE (28 dic) - leer esto primero; lo de "HISTÓRICO" ya no manda
- En producción: 10.15 (`main`). Volver atrás: `e127ad2` (10.14).
- 10.6: chat con cámara (foto, video, Cápsula con 8 filtros), galería dentro de "+", estilos Cobalto, Cristal, Perla y Línea (panel > App > Chat). Hasta 16 MB, pasan por la sala sin guardarse. Inicio ajustado a pantallas cortas. Probado solo en simulador; falta celular real, sobre todo iPhone.
- 10.4: en el inicio con cuenta, panel de planes (precios de lanzamiento) y panel MEN con 9 modelos (fotos IA del dueño, marcadas como ilustrativas), cada uno con su perfil en /men/. Se mueven solo al tocar. Falta probar en celular, poner nombres y cambiar el modelo 9 (se parece al 7). Antes del 29 ene 2027: enlaces Clip nuevos en CLIP_ONE_REG, CLIP_X_REG, CLIP_DELUXE_REG.
- 10.5: perfiles de ejemplo con nombres ficticios, sección "Este espacio es para ti" y registro por correo. Precios propuestos 7/14/28 días: $99/$169/$279, por confirmar. Sigue: registro dentro de la app con verificación real (identificación y selfie, aprueba el dueño) y botón de WhatsApp del modelo.
- Sigue ahora: limpieza de estilos (refactorizar `theme.css`) en rama aparte, sin funciones nuevas.
- No publicar sin que el dueño diga "publica" o "aplicar".
- 10.3 (pedido del dueño 28 dic): engrane junto a la foto; un panel con Sala, App y Cuenta; nada se encima; chat con burbujas y herramientas en "+"; Invitar abre directo; SUPER KEY con límite de espera y aviso técnico. Falta: celular real, Panel de admin con sesión de Google y ver qué dice el aviso de SUPER KEY en vivo.
- Queda: probar en 2 cels, revisar montos Clip, nombre y domicilio del responsable en el aviso de privacidad (el correo ya está) y catálogo MEN.
- Dueño: trabaja desde el celular, español sencillo, breve. No tocar NEXO, no quitar funciones, sin emojis ni neón.
- Sigue: Panel de administración (puntos 5-7), después SUPER KEY guardar/grabar, después Correos.

## 10.1 (28 dic) - publicada en `main`
- Video directo (`?directo=1`) eliminado: todo pasa por Cloudflare.
- SUPER KEY: un toque con el dedo algo movido se tomaba como arrastre y no abría. Corregido. "Preguntar" dice si no está activado (falta `GEMINI_API_KEY`).
- Cobro: probado en local con `SUITES=1`: sin pase entran 4, con Suite X hasta 10. Si el pase vence a media reunión, ahora avisa 3 minutos antes de cerrar.
- `wrangler.worker.toml` con `keep_vars = true` (las variables del panel no se borran al publicar).
- Quitados `@google/genai` y `bun.lock`. `firebase-applet-config.json` SÍ se usa (entrada con Google).
- Claves: no se encontraron secretos en archivos ni historial (la apiKey de Firebase es pública por diseño). Los links de Clip por defecto siguen en `functions/api/plans.ts`.
- Despliegue: solo `workers/app.ts` + `wrangler.worker.toml`; no existen `wrangler.toml` ni `_worker.js`.
- Falta: celulares reales. No se revisó a fondo todo `rtc.js`.

- Segunda vuelta (28 dic, pedido del dueño): dictado presta el micrófono de la llamada mientras escribe (`js/voz-texto.js`); traductor en el chat; tocar un mensaje abre Responder, Copiar, Traducir; Frases; ubicación en 5 s como tarjeta con Google Maps y Apple Maps; anfitrión en un solo botón chico (sala de espera, pausa, silencio). Privacidad actualizada.
- Falta en celular real: que el dictado sí escriba (simulado no lo prueba). En iPhone instalado puede no existir: usar el micrófono del teclado.
- Idea pendiente de confirmar: enviar fotos en el chat.

## PEDIDOS DEL DUEÑO (28 dic)
1. [hecho] Planes y límites en el servidor.
2. [hecho] Apagar `?directo=1`.
3. [hecho] Revisar claves.
4. [parcial] SUPER KEY: abre. Pendiente guardar imágenes y videos, grabar (con aviso visible a todos), mostrar/transmitir sin cambiar de pantalla.
5. Botón Admin en el inicio solo para `ADMIN_EMAIL`; tarjetas: en línea, salas y personas, nuevos de la semana, horas de video del mes contra 1,000 GB con semáforo, pases activos y por vencer, ventas del mes, fallos. Quitar Uptime.
6. Cuentas: foto, nombre, correo, registro, última visita, plan.
7. Modo Soporte: etiqueta "Soporte" visible, o incógnito solo con datos técnicos (sin audio ni video). Anotarlo en Términos.
8. [hecho] Quitar `@google/genai` y `bun.lock`.
9. [hecho] Archivos de despliegue.
10. [parcial] Revisar `rtc.js`, `RoomDurableObject.ts`, `push.ts`, `sw.js`.
11. [hecho] CHECKPOINT y README.
12. Correos (fase 2): pestaña en Admin, servicio gratis, vista previa, envío de prueba, historial, baja, máximo 1 promocional cada 3 días. 1 bienvenida; 2 a los 3 días sin entrar (máx. 2); 3 vio planes y no compró (24 h); 4 compra (uno por plan); 5 encuesta a la semana; 6 un día antes de vencer; 7 a los 3 días de vencer.


## 10.2 (28 dic) — publicada en `main` con permiso del dueño ("Publicar")
- Contacto `hola.spacesuite@protonmail.com`: "Escríbenos" en lobby y Ajustes → App; privacidad y términos.
- Portadas al compartir (Admin → Marca), solo la cuenta `ADMIN_EMAIL`: imagen y título por motivo (app, sala) y por botón. El enlace lleva `?s=motivo.boton`.
- Fotos para redes generales: ahora también solo el dueño.
- Editor de foto de perfil: círculo aplastado corregido y sin punteado.
- Editor de fotos nuevo (`js/photo-tools.js`): mover, pellizcar, girar, filtros, brillo, sombra; sin barra de acercar.
- Portadas con identidad (`js/brand-cover.js`): la S, +18 y los iconos de la sala; un icono por botón, casi sin texto.
- Probado solo simulado. Para volver atrás: `d4c7e95` (10.1).

## 10.1 — SIN publicar
- Inicio: planes rotando arriba y MEN•SUITE abajo (`/men/`, +18, sin perfiles aún).
- Precios de lanzamiento hasta el 28 ene 2027 (79/129/179; después 109/159/229). Desde el 29 la tarjeta necesita `CLIP_ONE_REG`, `CLIP_X_REG`, `CLIP_DELUXE_REG`.
- Para volver atrás: `2f1fbc6` (10.0).

## 10.0 (28 dic) — publicada en `main` con permiso del dueño ("Publica")
- Orden visual: fondo negro, ventanas traslúcidas, azul solo en detalles, info en oro rosado; Espera, Pausa y Silencio como botones visibles; menús sin repeticiones. Estilos duplicados limpiados.
- Avisos con la app cerrada (campana en inicio y sala): "alguien entró / espera" al dueño; "la sala se abrió" a quienes activaron la campana. `functions/_shared/push.ts`; llaves en D1 (`app_keys`), se crean solas.
- Avisos: Suite Deluxe y primeros 7 días de la cuenta (con SUITES apagado, todos).
- El enlace se copia al compartir, invitar y entrar.
- Falta verlo en celulares reales (sobre todo que llegue el aviso). Para volver atrás: `16200c8` (9.9).

## 9.9 (27 dic) — publicada en `main` con permiso del dueño
- Anfitrión manda a espera a uno o a todos y "Admitir a todos"; recargar no lo salta.
- Pausa con anuncio propio ("Tu llave"; falta el comercial definitivo) y "Silenciar audio de la sala".
- Falta verlo en celulares reales. Para volver atrás: `8c41ed4` (9.8, ya publicada).
- MEN y los dos paneles NO van aquí; si se publican, llevan el siguiente número.

## 9.8 (27 dic) — publicada
- Silenciar (anfitrión o Administración) es callado y BLOQUEA el micro hasta "Permitir micro"; recargar no lo quita.
- Pedir cámara abre una ventana al invitado: encenderla o salir de la sala.
- Arreglado: había dos manejadores de `host:mute`; servidor local ya soporta silenciar, pedir cámara y estado.
- Sin destello al tocar. Barras de arriba y abajo fijas; el toque solo muestra/oculta los modos de vista.
- Solo compilado; falta verlo en cel real.

## 9.7 (26 dic) — publicada junto con la 9.8
- Panel Sala: tu estado (Vuelvo enseguida, En pausa, No disponible), cam/mic de cada quien; anfitrión silencia a uno o a todos y pide encender cámara (nunca la fuerza).
- Probado en servidor local con 2 usuarios simulados; falta cel real. Para volver atrás: `9e83fbc` (9.6).
- Sigue: mandar a sala de espera (uno/varios/todos), pausa con comercial, silenciar audio de la sala.

## HISTÓRICO - RELEVO (26 dic, 22:46)
- En producción: 9.6 (`main`). Dueño trabaja desde el celular, en español; directo y sin rodeos. No publicar sin que diga "publica" o "aplicar".
- Falta probar en celulares reales: Transmitir (barra), deslizar entre vistas, ES/EN, paneles, video/audio con 2+ personas.
- Inglés: texto nuevo = línea nueva en `js/i18n-en.js`. Pueden quedar frases sueltas.
- Pendientes anteriores: planes y cobro validados en servidor (no poner SUITES=1; faltan correo del responsable y respuesta de Clip), probar más de 12 personas.
- No tocar NEXO. No quitar funciones. Nada de emojis, neón ni iconos genéricos.

## 9.6 (26 dic) — publicada en `main` con permiso del dueño ("Aplicar")
- Deslizar izquierda/derecha cambia Cuadrícula → Destacado → Panorama con transición. Con el dedo no funcionaba: el navegador cancelaba los eventos pointer; ahora usa touch.
- Botón Transmitir directo en la barra de la sala (sigue también dentro de Invitar).
- S grande en el inicio con cuenta; paneles en azul y blanco sobre fondo más oscuro.
- Probado solo simulado, con 1 persona. Para volver atrás: `45656ae` (9.5).

## 9.5 (26 dic) — publicada en `main` con permiso del dueño ("Aplicar")
- Inglés en toda la app (`js/i18n-en.js`: "español|english"; texto nuevo = línea nueva) y en términos y privacidad (traducción de referencia).
- Botón ES/EN arriba a la derecha con banderas redondas (México y España; EE. UU. y Reino Unido).
- Probado solo simulado. Para volver atrás: `9fdebb6` (9.4).

## 9.4 (26 dic) — publicada en `main` con permiso del dueño (incluye 9.3)
- El dueño pidió de vuelta los botones-icono de la 8.6 (al frente al tocar): `js/ui-icons.js` regresa. Esto anula el "No volver" de la 8.8.
- Botón ES/EN con banderas en el inicio (`js/i18n.js`). En inglés van traducidas las pantallas principales; faltan planes, chat, avisos y textos legales.
- Probado solo simulado, sin cuenta de Google. Para volver atrás: `aafb3e4` (9.2).

## 9.2 (26 dic) — publicada en `main` con permiso del dueño
- Chat: responder deslizando, reacciones, dictado, ubicación, Visto, escribiendo, reenvío sin señal, eliminar para todos. Corregido: cita de privados ajenos.
- Admin → Marca → Fotos para redes (máx. 6): la marcada sale al compartir el enlace. Solo adultos.
- Probado solo simulado. Falta cel real. La 9.1 quedó incluida. Para volver atrás: `c88b113`.

## 9.1 (26 dic) — SIN publicar, rama `v9.1`
- Parche 9.1 (entrada en fundido, instalar de un toque, perfil grande, Tu llave con foto, Mi Suite en un renglón) unido con `circulo-perfil`: el círculo abre directo la foto.
- Falta: probar en cel real. Para publicar: unir a `main` con permiso.

## 9.0 (26 dic) — publicada en `main` con permiso del dueño
- Parche del otro chat unido sobre la 8.9 (sin quitar reportar/vetar, prueba de sonido ni salas del administrador sin tope): intro S, aceptación legal nueva, Instalar/Compartir, foto de inicio `portada-2.jpg`, `planes.jpg`, pases One $79 (4, 24 h), X $129 (10, 7 días), Deluxe $179 (20, 30 días) con límites por pase y reembolsos.
- Los links de Clip van en `functions/api/plans.ts` (las variables `CLIP_ONE`, `CLIP_X`, `CLIP_DELUXE` los reemplazan). `SUITES` sigue sin ponerse: no cobra.
- `portada.jpg` sigue fuera. Falta: correo del responsable, respuesta de Clip, cel real.
- Para volver atrás: `166c0ec` (8.9).

## 8.9 (26 dic) — publicada en `main` con permiso del dueño
- Quitada la leyenda "Si no se oyen en la llamada" (el dueño probó con 2 cels y sí se oye; "no se oye" queda cerrado).
- La instalación de la 8.8 salió en error en Cloudflare; el código es el mismo más este cambio.

## 8.8 (26 dic) — publicada en `main` con permiso
- Ajustes → Prueba de sonido (`js/sound-test.js`). PENDIENTE: causa de "no se oye" (ambos con micro encendido, video sí); esperar capturas.
- El tope de personas solo lo ve el anfitrión; salas del administrador sin tope (1000). Se oyen ~20 y se ven 12 a la vez.
- 8.7 + `reportar` (reportar, vetar, salas llenas, textos legales).
- Botones e iconos vueltos al estilo de la 8.5 (el que prefiere el dueño); se conservan los arreglos de encimados de la 8.6. No volver a `js/ui-icons.js`.
- Borrar a mano la rama `panel-fotos` (el chat no tiene permiso).

## 8.7 (26 dic) — publicada en `main` con permiso del dueño
- Pantallas de planes y pago (tarjeta Clip, SPEI, depósito) con `assets/panel-pago.jpg`. No cobran mientras `SUITES` no sea 1.
- Retiradas `portada.jpg` y `promo-*`: las personas pueden parecer menores de 18. NO restaurarlas, ni usar `panel-entrada.jpg` o `panel-planes.jpg` de la rama `panel-fotos`.
- Toda foto nueva: solo adultos que se vean claramente adultos.
- `reportar` sigue sin publicar. Para volver atrás NO usar commits anteriores (traen esas fotos); corregir hacia adelante.

## 8.6 (26 dic) — publicada en `main` con permiso del dueño
- Botones sin cuadros, icono blanco + nombre (`js/ui-icons.js`, según el texto del botón), crecen al tocar. Círculo de perfil grande (lobby) y mediano (sala). Chat y Reacciones ya no se enciman; controles de video y aviso de transmisión tampoco; barra de línea fina.
- Probado solo en navegador simulado. Falta celular. Para volver atrás: `e210083`.

## HISTÓRICO - RELEVO ACTUAL (26 dic; leer solo esto para empezar, vale sobre lo de abajo)
RAMA panel-8.5: ya incluida en la 8.7.
(sigue vigente) NO usar panel-entrada.jpg ni panel-planes.jpg (rama panel-fotos): las personas pueden parecer menores de 18.

ESTADO
- main = 8.6 publicada. Planes y límites apagados (se encienden con SUITES=1).
- Rama reportar, SIN publicar: reportar y vetar personas, salas llenas, textos legales. Se une a main sin choques.
- Rama panel-fotos, SIN publicar: mis 3 fotos en assets/panel-*.jpg y pantallas de planes y pago. Está hecha sobre la 8.3 y sin ver funcionando. NO unirla: pasar fotos y pantallas a mano sobre la 8.5.

HAZ
1. Poner mis fotos (entrada, planes, pago) y las pantallas como mi diseño: tarjeta (Clip), SPEI, depósito. No borrar nada de lo nuevo.
2. Enseñarme capturas antes de publicar.

REGLAS
- Las fotos sí o sí van, y Clip también. Yo contacto a Clip el lunes 28 dic (su contrato 10.5 y 10.6 prohíbe "Sexo" y "Pornografía").
- Corregir textos: "24 horas", "7 días", Suite One hasta 4; el pase se activa cuando yo confirmo el pago.
- Datos de cobro solo en Cloudflare, nunca en el repositorio ni en el chat.
- No publicar sin que yo diga "publica". Contestar en español, breve; uso el celular.

## 8.2 (25 dic) — estilo de portada, publicada en `main` con permiso del dueño
- Botones como la portada, barra de la sala con nombres, nombres y tiempo en azul, imagen de sala vacía de fondo, pantalla de Membresías y Pago (no cobra nada; lo dice).
- Atrás del teléfono: cierra lo abierto; en la sala pregunta antes de salir.
- Probado en navegador simulado (390, 320 y acostado). Falta teléfono real.
- OJO: la rama `suites` también se llama 8.2; al unirla debe ser 8.3. Para volver atrás: `a8d16a1`.

## 8.5 (26 dic) — publicada en `main` con permiso del dueño
- Botones encimados (capturas del dueño): menús Vista/Invitar, Dictar, Reacciones y el nombre quedan arriba de la barra; `js/dock-space.js` mide la barra (--dockh). Probado en navegador simulado. Para volver atrás: `5f8f322` (8.4).
- Sala: se quitó el botón Vista de la barra; las vistas y Reacciones flotan arriba de la barra. Deslizar cambia la vista (con varias páginas de cámaras, pasa de página).
- Un toque: botones. Dos toques: barra de arriba. Aviso fino al entrar.
- Ajustes (icono de controles): Pantalla, Sala, Anfitrión (aquí quedó la Administración del escudo).
- Arriba: llave = Cuenta y app (App, Chat, Cuenta); persona = Mi perfil.
- Portada: S grande sin cuadro; la frase "Tú abres la puerta." reemplaza el lema (estaba en theme.css).
- Chat arriba de la barra. Probado solo en simulador, sin un segundo participante.
- Pendiente: las imágenes al compartir (`promo-*`) aún traen el lema viejo; las nuevas `lema-*` están sin conectar.

## 8.4 (25 dic) — publicada en `main` con permiso del dueño
- Sin Latidos ni Tienda a la vista; "Estudio" pasó a "Reacciones" (reacciones comunes, mano, temporizador; se quitaron encuesta, cartas, clima y onda).
- Recuadros transparentes, iconos al doble, acomodo vertical/horizontal; "Membresías" ahora es "Tu llave"; inicio con menos texto y botón Cerrar sesión.
- Reacciones con iconos blancos rellenos (el dueño NO quiere emojis ni neón). Sonidos nuevos en `js/icons.js` (inicio, llegada, salida, aviso, mensaje). Cerrar/regresar deslizando, tocando fuera o con Esc (`js/gestures.js`).
- Probado solo en navegador simulado. Faltan las imágenes del panel que manda el dueño. Para volver atrás: `c43841a` (8.3).

## 8.3 (25 dic) — publicada en `main` con permiso del dueño (unida con la 8.2)
- Une `suites` (límites), `video-ligero` y, de `pendientes`, solo los avisos en Android.
- Nuevo: pantalla Planes (`js/plans.js`, `functions/api/plans.ts`) y "Pase" en Administración → usuarios. Todo lo de planes y límites se enciende solo con `SUITES`=1.
- Cobro: variables en Cloudflare `CLIP_NOCHE`, `CLIP_SEMANA`, `CLIP_RESIDENTE` (links), `PAGO_SPEI`, `PAGO_TIENDA`. Nunca en el repositorio.
- Clip: su contrato (10.5 y 10.6) prohíbe "Sexo" y "Pornografía" y lo que dañe su imagen. Falta respuesta de Clip por escrito.
- Falta: imágenes del panel (no se han recibido aquí) y prueba en cels. Para volver atrás: `0e2f439` (8.2).

## 7.9 (24 dic, noche) — publicada en `main` con permiso del dueño
- Invitar y Compartir app: Telegram, X, Correo y Reddit (además de Compartir, WhatsApp y QR). Icono de correo ahora es un sobre.
- Vistas: Cuadrícula, Destacado (antes Foco Pro; ya no sigue a quien habla) y Panorama (antes Cine; franja al centro).
- Limpieza pedida por el dueño: se quitaron los filtros de cámara y los repetidos del Estudio (voltear, subtítulos, transmisión; siguen en sus otros lugares), la barra de Transparencia del chat y el interruptor repetido "Sonido de mensajes". La pestaña del Estudio ahora es "Clima".
- Causa probable: los filtros solo se veían en el propio teléfono; la transparencia era negro sobre video oscuro.
- Probado en navegador simulado solo la hoja Invitar; falta todo en teléfono real.
- Para volver atrás: `2af78b1`.
- Por decidir: esconder Planes y Tienda (precios en USD, no cobran).

## 7.8 (24 dic, noche) — publicada en `main` con permiso del dueño
- Workers Builds correcto en `fcaa9a7`. Para volver atrás: `69c5c22` (7.7).
- Textos nuevos de Salir / Cerrar sala para todos.
- Arreglado con teléfono acostado: chat encima de los botones, textos encimados en portada y logo cortado en el lobby.
- `mesh-engine.js` agregado a la caché (sw v22) y al servidor local.
- Cerrar sesión: visible en inicio con sesión, en Cuenta y en Ajustes → Cuenta dentro de la sala (pregunta antes; solo cierra la cuenta, no saca de la sala).
- Probado en navegador simulado. Falta: teléfonos reales, audio/video, Google.
- Pendiente de limpieza: estilos repetidos entre styles.css y theme.css.

## 7.7 (24 dic, noche) — publicada en `main` con permiso del dueño
- Se quitó la sala de respaldo (partía las reuniones): ahora solo reintenta la sala real.
- Abrir sala o tomar el mando exige sesión de Google; los invitados siguen entrando por enlace con aprobación.
- SUPER KEY: solo con sesión de Google o dentro de una sala; tope 15 por minuto. La revisión por navegador ya no consulta a Google.
- Administración muestra las salas en vivo (tabla `live_rooms`, se crea sola) y sí cierra, bloquea y silencia.
- Probado en local con anfitrión e invitado simulados (servidor y botones). Falta: teléfonos reales, audio/video (sin claves en local) y Google real.
- CORRECCIÓN: la 7.6 SÍ está instalada (compilaciones de `main` correctas en 0c18791 y 97e93dc). Los fallos son de la vista previa de las ramas (`wrangler preview` pide sección `[previews]`); no afectan la app. Ver con: check-runs?filter=all.
- Por decidir: bajar calidad en salas grandes. Gratis 1,000 GB al mes; peor caso ~30 h con 15 personas, ~17 h con 20.
- Para volver atrás: `97e93dc`.

## Revisión 24 dic, noche (otro chat; si algo de abajo dice distinto, vale esto)
- 7.6 subida a `main` el 24 dic con permiso del dueño. OJO: subir no es instalar; revisar el resultado `Workers Builds` del commit (falló en 21e0b93, 31e4dd0 y 0c18791; 7.5 sí pasó). Para volver atrás: `9f4a6b8` (7.5).
- `salas-directas` ya está dentro de `main` (7.5), no "sin publicar"; sigue activándose solo con `?directo=1`.
- La limpieza de `arreglo-correo` ya está dentro de `main`; no queda nada pendiente en esa rama.
- Revisado de 7.6: se publica directo sobre 7.5 sin choques, sintaxis de la app correcta, y la pantalla de entrada abre sin errores en teléfono simulado (igual que 7.5). No se revisó dentro de una sala ni con Google.
- `dev-server.mjs` no sirve `mesh-engine.js` (solo afecta pruebas locales).
- Siguiente: pruebas en teléfonos (pendiente 1) sobre la 7.6.

## 8.1 (25 dic) — audio hasta 20, video 12
- Se escucha a 19 además de ti; video de 12 a la vez (primero lo que se ve y la pantalla transmitida). Al cambiar entre solo audio y video, el audio anterior sigue hasta que entra la nueva conexión.
- Archivos: sfu-engine.js, js/rtc.js, workers/app.ts (`audioOnly`), sw v25, version 8.1. Para volver atrás: `92f71ac` (8.0).
- Probado solo con simulación (25 personas). Falta: cels reales (2, 4, 5, 10+). Ojo: el tope de sala sigue en 50; de la persona 21 en adelante no todos se oyen.

## MEMBRESÍAS (decidido por el dueño el 25 dic 2026; vale sobre propuestas anteriores; aún NO está en la app)
| Sala | Personas | Tiempo | Cobro |
|---|---|---|---|
| Suite One | hasta 4 | 20 min (aviso a los 17; se puede abrir otra) | gratis |
| Suite X | 5 a 10 | sin límite | paga quien la abre |
| Suite Deluxe | 11 a 20 | sin límite | paga quien la abre |

- Los invitados de una Suite X o Deluxe entran gratis y ven a todos (sin límite de 4 cámaras).
- Invitado: gratis por enlace, sin registro, solo esa sala. Huésped: gratis con cuenta, abre su Suite.
- Pases: Noche $49 (24 h), Semana $99, Residente $179 MXN (mes + SUPER KEY extra).
- El Lobby: ver salas abiertas y viajar entre ellas.
- Cobro: SPEI o depósito en tienda que el dueño aprueba; tarjeta o link con Clip. Nada de Mercado Pago. No guardar datos bancarios en el repositorio.
- Antes de cobrar con Clip: su regla prohíbe contenido para adultos; confirmar con Clip que acepta la app.
- Límites de personas y tiempo, y el plan de cada quien, se validan en el servidor.

## HISTÓRICO - Relevo anterior (25 dic)
- En `main`: 8.5 (26 dic). Para volver atrás: `5f8f322` (8.4). La próxima versión es 8.6 (caché hoy v29). Falta probar en cels reales. El dueño: no quitar nada sin que lo pida; no emojis; nada de NEXO en esta app; la foto de inicio se queda.
- Después (25 dic, con permiso): el aviso de privacidad dice cuánto dura el chat y el chat se borra al cerrar la sala. Para quitar solo esto: `5d26763`.
- PRUEBA REAL (25 dic): el dueño probó con 3, 7 y 10 cels, todo bien; con 12 bien pero no muy fluido (mejorar antes de vender Deluxe). Falta más de 12 (ahí el video topa en 12 y se debe oír hasta 20) y `?directo=1`.
- `suites`, `video-ligero`, `planes-y-pendientes` y los avisos Android ya están en 8.3; no volver a unirlas.
- 8.0: sala vacía olvida chat y admitidos; solo el dueño (su cuenta) toma el mando; salida cabe con cel acostado; sin Latidos gratis por tocar "Invitar"; OneSignal quitado (`js/push.js` borrado); Planes oculto (botones quitados de `js/lobby.js`; la pantalla `plans` sigue ahí para las membresías).
- ANTES DE CAMBIAR ALGO: bajar `main` de nuevo (`git pull`). No subir archivos completos de una copia vieja. Versión en `js/update.js`, `version.json` y caché de `sw.js` (hoy v26).
- Membresías: ver la tabla de arriba. 8.1: se oye hasta 20 y video 12; falta probarlo en cels antes de vender Suite Deluxe.
- Otros pendientes: pruebas en cels; `?directo=1` en cels; planes y cobro validados en servidor; avisos probablemente no salen en Android; bajar consumo y probar 10-20.
- Dueño: español, breve, desde el cel. Pedir permiso ("publica") antes de subir app a `main`. No gastar tokens de más.
- PANEL DE PLANES (imagen que mandó el dueño el 25 dic, "así será"; pedirle la imagen en el chat que la haga): 1) Entrada: logo, "Salas de video privadas · solo +18", foto, "Lo que buscas, ahora. Tu llave al acceso privado", botón Entrar. 2) Planes y membresías: Suite One gratis 20 min, Suite X hasta 10, Suite Deluxe hasta 20; pases Noche $49, Semana $99, Residente $179 MXN; botón "Elegir plan". 3) Pago manual: tarjeta, SPEI, depósito en tienda; botón "Procesar pago". Azul sobre fondo oscuro.
  - Corregir al hacerlo: "24 hores" y "7 dias"; Suite One debe decir "hasta 4"; el pago es manual, así que avisar que el pase se activa cuando el dueño lo aprueba (no prometer "100% encriptado"); las fotos sin camisa pueden hacer que Clip rechace la cuenta (confirmar antes).
- Avisos en Android: hay arreglo sin publicar en la rama `pendientes` (commit `f01b8a5`): tomar SOLO `_notifySystem` de `js/room-ui.js` y `notificationclick` de `sw.js`. No unir la rama completa: lo demás ya quedó resuelto de otra forma en 8.1. No probado en un Android.

## 8.2 — límites de Suites (rama `suites`, SIN publicar)
- Apagado; se enciende con el secreto `SUITES` = `1` en Cloudflare. One: 4 personas, 20 min (aviso a los 17). Con pase o administrador: 20 personas, sin límite.
- Pase: `POST /api/admin/users/pass` `{email, days}` (Noche 1, Semana 7, Residente 30; 0 quita). FALTA el botón en Administración (chat de visual) y el cobro.
- Probado solo con simulación. No encender antes de probar en cels y tener el botón.

## 8.2 — video ligero en salas de 10 o más (rama `video-ligero`, SIN publicar)
- Cada cel manda: 10-12 personas 350 kbps y 20 cps (antes 600 y 24); 13-20, 250 y 15. Hasta 9 no cambia. Sin probar en cels.
- Si se publica, la rama `suites` debe pasar a 8.3 (sw v27). Para volver atrás: `main` antes de unir.

## HISTÓRICO - RELEVO (leer primero; con esto se sigue en cualquier chat o cuenta)
**Para empezar:** "Sigue spaceSUITE. Lee CHECKPOINT.md de main y haz: ___"
**Para cerrar:** "Dame el relevo" = actualizar esta sección (estado, pendientes, qué falta probar), guardarla y contestar en 5 líneas.
**Automático:** al terminar cada cambio, actualizar esta sección y guardarla sin que lo pidan, para que cambiar de chat no dependa de un cierre.

**Cómo trabajar con el dueño**
- Español, breve, sin tecnicismos; decirle solo lo que debe hacer él. Trabaja desde el celular, sin computadora.
- Entregar al terminar un bloque; revisar antes la app completa (sintaxis, lógica, funciones, encimados). Ahorrar pasos y tokens.
- Nunca pedir ni pegar claves en el chat (van en variables de Cloudflare). No publicar datos personales.
- Solo recursos sin costo. Pedir permiso antes de publicar en `main`. Solo una cuenta publica.

**Diseño:** azul rey intenso mate, letra muy fina, solo trazos de iconos (sin paneles), transparente sobre el video, sin sombras ni neón, nada encimado. Excepción pedida por el dueño (7.3): los iconos blancos llevan un contorno oscuro finísimo para verse sobre video claro.

**Estado:** versión 7.9 en `main` (subir `js/update.js` y `version.json` juntos, y la caché en `sw.js`). Repositorio nuevo: `s-p-a-c-e-s-u-i-t-e-app/spacesuite`. Video directo solo con `?directo=1` del anfitrión; falta probar en teléfonos (2, 4 y 5). Visual y pagos van en otro chat. Para volver atrás: `69c5c22`.

**Ahora (24 dic, tarde):** el dueño va a señalar varios puntos de la app que no han mejorado o están mal (también visuales). Juntarlos, separarlos en lógica o imagen y ordenarlos con él antes de cambiar código. Reparto entre chats sin confirmar (propuesta: uno estructura y lógica, otro visuales). La verificación de correo no es falla (cerrado). La rama `arreglo-correo` (otro chat) tiene una limpieza sin publicar: no pisarla.

**Producto:** reuniones de adultos para convivir, inicio en México, 15-20 por reunión. Base gratis y pagos fáciles; lo principal: que no los bloqueen y conectarse cuando sea, sin límite de tiempo.

**Pendiente, en orden (24 dic, 7.8):** 1) probar con 2, 4 y 5 cels (video, audio, reconexión, Google, cerrar sesión); 2) `?directo=1` en cels reales; 3) planes y cobro validados en servidor; 4) bajar consumo y probar 10-20; 5) limpiar estilos repetidos.

**Detalle de pendientes anteriores**
1. Probar en teléfonos: versión 7.4, dictado, traducción, compartir pantalla. Revisado en código el 24 dic (sin teléfono): sintaxis correcta; la traducción no se pudo probar en vivo. Compartir pantalla normalmente no funciona en navegadores de celular (Android ni iPhone); no contarlo como falla nueva. La idea de hacer APK quedó de lado.
2. Planes, prueba y ventana de pago con aprobación del dueño (en el servidor). Propuesta sin confirmar: Gratis (sala de 4, sin límite de tiempo), prueba 7 días, Noche $49, Semana $99, Mes $179 MXN. Cobro manual al inicio (transferencia, depósito en tienda, Clip). Hoy la app no cobra nada y "Latidos"/prueba se guardan solo en el teléfono.
3. Salas de 4 directas entre teléfonos (aprobado junto con Cloudflare para salas de pago).
   - EN PRUEBA (rama `salas-directas`, sin publicar): `mesh-engine.js` + `meta.transport` en la sala. Solo se activa si el anfitrión abre la app con `?directo=1` (`?directo=0` lo apaga). Con 5 personas, app vieja o conexión fallida pasa solo al servidor de video y ahí se queda hasta vaciarse. Probado con 4 teléfonos simulados; falta en teléfonos reales. Ojo privacidad: en directo los participantes pueden ver la IP de los demás. Para activarlo para todos: quitar la condición `directTest` en `syncTransport`.
4. Bajar consumo de video y probar con 10-20 personas. Material para redes.

## 7.6 (24 dic, hecha en la rama `limpieza-botones`; subida a `main`)
- Escudo: el número ya se actualiza y Administración muestra Admitir / No.
- Quitados botones repetidos (compartir, invitar, ajustes, cuenta, lobby) y "Retirar último invitado" (se quita desde la lista de personas).
- Compartir queda en: Compartir, WhatsApp, QR, Copiar. Quitado el botón "7 días + 3 Latidos" (era solo del teléfono).
- Probado en navegador simulado con anfitrión e invitado. Falta teléfono real.
- Por decidir: pantalla Planes y Tienda son de una versión anterior (precios en USD, no cobran).
- Por revisar: vista previa del enlace en redes (en código está bien; falta ver la dirección real). No revisados a fondo: panel Admin, SUPER KEY, transmisión de videos.
- Para volver atrás: `9f4a6b8` (7.5).

## Notas del dueño (de otros chats)
- SUPER KEY: quiere más funciones de pago después: guardar imágenes y videos, grabar, mostrar o transmitir cosas sin cambiar de pantalla.
- La cuenta de Google del dueño es la administradora (variable `ADMIN_EMAIL` en Cloudflare).
- Quiere material promocional para redes y pagar/cobrar sin complicaciones; calcula unas 5 personas que paguen por reunión.

## Hecho
- Video por Cloudflare Calls funcionando (audio y cámara probados con 2 y 3 personas).
- Ronda 4: el servidor saca a quien lleva 35 s sin señal; al volver a la app se reentra a la sala; botones de compartir pantalla solo donde funcionan.
- Ronda 5: conexión de video más rápida (sin esperar 3 s de ICE), detección de congelado en 12 s, ruta de video con consultas en paralelo.
- Limpieza: se quitó `www/`, zips, capturas y configs viejas. Tope de sala en 50.

- Ronda 6: el video solo lo usa quien está dentro de la sala; tope por persona; se quitaron las rutas de video sin uso.

- Ronda 7: el relevo (TURN) solo se entrega a quien está dentro de una sala.

- Ronda 8: cámara en 720p; con hasta 6 personas ya no se baja la calidad.

- Ronda 9: revisión de botones encimados en celular (Salir flotante y etiqueta de Micrófono).

- Se borraron los archivos de la versión anterior (Pages).

- Ronda 10: tras apagar y prender la pantalla vuelven video y micrófono; botón "Transmitir" visible en Android; la app abre sin esperar a Google ni avisos.
- Ronda 11: si la otra persona sale a otra app o bloquea, en vez de imagen pegada se muestra su inicial (por probar en celular).

- 7.0: nuevo estilo del prototipo (theme.css): portada, video de borde a borde, comandos finos con abanicos flotantes (compartir y vista), todo traslúcido. Para volver atrás, revertir esta ronda.

- 7.1 (24 dic): chat y Ajustes en pestañas, lupa en botones, portada y pantalla final con fotos, QR, administración, SUPER KEY nuevo, imágenes promocionales. Para volver atrás: `7d261b3` (7.0).
- 7.2 (24 dic): une el trabajo de las dos cuentas: burbuja SUPER KEY flotante (js/superkey-bubble.js), sin entradas duplicadas, S del logo en lugar de la inicial, "· ya vuelve". Para volver atrás: `4514f64` (7.1). Pendiente: planes/pagos con aprobación; salas de 4 directas. Regla: solo recursos sin costo.

- 7.3 (24 dic, chat de estructura y lógica): contorno fino e iconos de 25 px. Para volver atrás: `9f6ebf6` (7.2). Verificación de correo: revisada, no hay falla (workers/app.ts cierra correo y contraseña; solo Google).

- 7.4 (24 dic): aviso claro en Traducir cuando el texto ya está en el idioma elegido (sin probar en teléfono). Publicada con permiso del dueño. Para volver atrás: `d55fdd7` (7.3).

## Trabajo con dos cuentas
- Solo una publica código en `main`. Antes de cambiar algo: traer lo último de `main` y leer este archivo.
- Las pruebas van en `prueba-previews`.

## Si algo falla
Volver al commit `b5bb8db` (antes de la ronda 4) o `b63780c` (antes de la ronda 5) o `949d7a3` (antes de la ronda 6) o `cf408c9` (antes de la ronda 7) o `0dc1aa9` (antes de la ronda 8) o `dc07cf1` (antes de la ronda 9) o `97e4229` (antes de la ronda 10) o `a88518c` (antes de la ronda 11).

- 10.19: "Mi plan" (vigencia y cómo actualizar), candado de 10 min contra plan duplicado, correo "Plan activo" con pasos y aviso de versión más visible. Para volver atrás: `1971676`.
  - PUBLICADA el 30 dic 2026 (`edaf86e`); Cloudflare terminó bien. Falta abrir /version.json (debe decir 10.19) y probar en celular.
- 10.20 (31 dic): textos de "Mi plan" y del candado en inglés. Sin probar en celular. Para volver atrás: `3d292ec`.
- 10.21 (31 dic): el aviso "Tu plan está activo" ya no se abre si la persona salió del inicio mientras cargaba. Probado en navegador simulado. Para volver atrás: `7731855`.

## Pendiente
- Probar en 2 celulares el video protegido.
- NEXO. Galería + MODO. Reconexión móvil más fina.
- Quitar `@google/genai` de `package.json` junto con `bun.lock` (sin uso en el código).
