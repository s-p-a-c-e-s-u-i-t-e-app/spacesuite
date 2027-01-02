// Textos en inglés: "español|english", uno por línea. {} es una parte que cambia.
const T = `
Vuelvo|Back soon
Ocupado|Busy
Pedir palabra|Raise hand
Panel dueño|Owner panel
Reconectar|Reconnect
Probar sonido|Test sound
Sonidos|Sounds
Avisos con la app cerrada|Alerts when app is closed
Instalar|Install
Apagados|Off
Activados|On
Personas|People
Videollamada|Video call
Unirme con código|Join with code
Iniciar sesión / Crear cuenta|Sign in / Create account
Mi cuenta|My account
Quiero un plan|Get a plan
Registro como modelo|Model sign-up
Ayuda y contacto|Help and contact
Menú|Menu
Cerrar menú|Close menu
Toca: modos de vista · Desliza: cambia la vista|Tap: view modes · Swipe: change view
Vuelvo enseguida|Be right back
En pausa|On a break
No disponible|Unavailable
Disponible|Available
Cam sí|Camera on
Cam no|Camera off
Mic sí|Mic on
Mic no|Mic off
Mano|Hand up
Tu estado|Your status
Silenciar|Mute
Silenciar a todos|Mute everyone
Permitir micros|Allow mics
Todos a espera|All to waiting room
Espera|Waiting
¿Todos?|Everyone?
Admitir ({})|Admit ({})
Silencio|Silence
Silenciar micros|Mute mics
App y chat|App and chat
Se queda contigo en cualquier sala.|Stays with you in any room.
Conexión|Connection
A espera|To waiting room
A sala de espera|Sent to waiting room
Admitir a todos|Admit everyone
Admitiendo|Admitting
Pausa|Pause
Reanudar|Resume
Todos ven el anuncio|Everyone sees the ad
Muestra el anuncio a todos|Shows the ad to everyone
Silenciar audio de la sala|Mute room audio
Nadie oye nada|Nobody hears anything
Se oye normal|Audio is on
Permitir micro|Allow mic
Bloqueado|Locked
Bloqueado por el anfitrión|Locked by the host
Micrófono bloqueado|Microphone locked
Micrófono permitido|Microphone allowed
Micrófono bloqueado por el anfitrión|Microphone locked by the host
Pedir otra vez|Ask again
Encender cámara|Turn camera on
Salir de la sala|Leave room
Para seguir en la sala, enciéndela. Si no enciende, permite la cámara en tu navegador.|To stay in the room, turn it on. If it does not start, allow the camera in your browser.
Pedir cámara|Ask for camera
Petición enviada|Request sent
Micrófono apagado|Microphone off
El anfitrión te pide encender la cámara|The host asks you to turn on your camera
✓✓ Visto por {}|✓✓ Seen by {}
Visto|Seen
Cancelar respuesta|Cancel reply
Eliminar para todos|Delete for everyone
Toca otra vez para eliminar|Tap again to delete
Responder|Reply
Copiar|Copy
Mensaje copiado.|Message copied.
No se pudo copiar.|Could not copy.
Ubicación compartida|Shared location
Enviar mi ubicación|Send my location
Buscando tu ubicación…|Finding your location…
Permite la ubicación en tu teléfono.|Allow location on your phone.
No se encontró tu ubicación. Revisa que esté encendida.|Location not found. Check that it is on.
Este teléfono no permite compartir ubicación.|This phone cannot share location.
Escribe tu mensaje y elige el idioma. Para traducir uno recibido, tócalo.|Write your message and pick a language. Tap a received one to translate it.
El texto ya está en ese idioma.|The text is already in that language.
Saca a todos a esperar|Sends everyone to wait
Toca otra vez|Tap again
Pausar sala|Pause room
Tapa la sala a todos|Covers the room for everyone
Silenciar sala|Mute room
Activar sonido|Sound on
Nadie oye, tú tampoco|No one hears, not even you
Controles de anfitrión|Host controls
En pausa · En silencio|Paused · Muted
Dictar|Dictate
Escuchando…|Listening…
Ubicación|Location
Toca otra vez para enviar|Tap again to send
Buscando…|Searching…
Mi ubicación: {}|My location: {}
Sin permiso de ubicación|No location permission
¿Seguro que deseas cerrar sesión?|Are you sure you want to sign out?
Cancelar|Cancel
Cerrar sesión|Sign out
No se pudo cargar el acceso con Google. Cierra y abre la app.|Google sign-in could not load. Close and reopen the app.
No se pudo cargar la configuración de acceso.|Sign-in settings could not load.
Se cerró la ventana de acceso.|The sign-in window was closed.
Tu navegador bloqueó la ventana emergente.|Your browser blocked the pop-up.
No se pudo completar el acceso con Google.|Google sign-in could not be completed.
No se pudo iniciar sesión con Google.|Could not sign in with Google.
No se pudo iniciar sesión con Google|Could not sign in with Google
Obsidiana|Obsidian
Grafito|Graphite
Azul|Blue
Original|Original
Cine|Cinema
Ámbar|Amber
Retrato|Portrait
Cosmos|Cosmos
Esmeralda|Emerald
Índigo|Indigo
Prueba gratis|Free trial
Actualizado|Updated
¡spaceSUITE instalada en tu dispositivo!|spaceSUITE installed on your device!
Atrás|Back
Instalar App|Install app
Instalar app|Install app
Acceso directo|Shortcut
Video privado HD|Private HD video
Unirse con código|Join with a code
↻ Actualizar app · v{}|↻ Update app · v{}
Entrar a mi sala|Enter my room
Entra a tu sala|Sign in to your room
Un toque con tu cuenta de Google. Sin contraseñas nuevas.|One tap with your Google account. No new passwords.
Volver|Back
Conectando…|Connecting…
Continuar con Google|Continue with Google
Elige cómo entrar. Sin contraseñas nuevas.|Choose how to sign in. No new passwords.
El acceso por correo no está configurado.|Email sign-in is not set up.
Esta cuenta entra con Google.|This account signs in with Google.
Por hoy no se pueden enviar más códigos. Entra con Google.|No more codes can be sent today. Sign in with Google.
Pediste demasiados códigos. Entra con Google.|You asked for too many codes. Sign in with Google.
Espera un minuto antes de pedir otro código.|Wait a minute before asking for another code.
No se pudo enviar el correo.|The email could not be sent.
Código incorrecto o vencido.|Wrong or expired code.
Continuar con Telegram|Continue with Telegram
Continuar con Facebook|Continue with Facebook
Continuar con Microsoft|Continue with Microsoft
Tu correo|Your email
Código de 6 números|6-digit code
Mandarme un código|Send me a code
Usar otro correo|Use another email
Te mandamos un código. Revisa también spam.|We sent you a code. Check spam too.
Escribe un correo válido.|Enter a valid email.
No se pudo entrar con Telegram.|Could not sign in with Telegram.
No se pudo iniciar sesión.|Could not sign in.
No se pudo completar el acceso.|Sign-in could not be completed.
Ese correo ya entra de otra forma. Usa Google.|That email already signs in another way. Use Google.
No se pudo comprobar tu cuenta.|Your account could not be verified.
Poner o cambiar mi foto|Add or change my photo
Copiar los datos de mi sala|Copy my room details
Nueva sala|New room
Unirse|Join
Tu llave|Your key
Mi sala|My room
Clave {} · toca para copiar|Passcode {} · tap to copy
Comparte la app|Share the app
Desde $79|From $79
Que nadie se quede fuera: más gente, más tiempo, más noche|Leave no one out: more people, more time, more night
Te ves muy bien · ver mi perfil|Looking good · view my profile
Pon tu foto, tu gente quiere verte|Add your photo, your people want to see you
Tu nombre|Your name
Clave (opcional)|Passcode (optional)
Unirse a una sala|Join a room
Código y clave de la sala.|Room code and passcode.
Entrar|Enter
Compartir app|Share app
COMPARTIR APP|SHARE APP
Términos y condiciones|Terms and conditions
Privacidad|Privacy
Escríbenos|Write to us
Cerrar|Close
Foto de perfil|Profile photo
Nombre|Name
Sonidos y avisos|Sounds and alerts
Alertas, volumen y pantalla|Alerts, volume and screen
Personalizada|Custom
Subir o capturar|Upload or take
Mínimo 2 letras|At least 2 letters
Mínimo 2 letras.|At least 2 letters.
Editar nombre|Edit name
Guardar|Save
Activadas|On
Bloqueadas en navegador|Blocked in browser
No soportadas|Not supported
Pendientes|Pending
Alertas y Pantalla|Alerts and screen
Sonidos, notificaciones y orientación.|Sounds, notifications and orientation.
Efectos de sonido|Sound effects
Volumen|Volume
Probar|Test
Vibración háptica|Haptic vibration
Notificaciones reales|System notifications
Orientación de sala|Room orientation
Automática|Automatic
Horizontal|Landscape
Vertical|Portrait
Activos|On
Silenciados|Muted
Activa|On
Apagada|Off
Prueba de sonido reproducida|Test sound played
Código: {} Clave: {}|Code: {} Passcode: {}
Copiado|Copied
No se pudo copiar|Could not copy
Sonido reproducido|Sound played
Notificaciones activadas|Notifications on
Permiso no concedido|Permission not granted
No se pudieron activar|Could not turn on
Orientación guardada|Orientation saved
Escribe al menos 2 letras|Type at least 2 letters
Sesión cerrada|Signed out
Bienvenido a spaceSUITE|Welcome to spaceSUITE
Escribe el código de sala|Enter the room code
Invitado|Guest
Espacio insuficiente en IndexedDB|Not enough storage space
Memoria del navegador llena; borra algunos archivos de la playlist.|Browser storage is full; delete some playlist files.
No se pudieron guardar los archivos en IndexedDB.|The files could not be saved.
Quédate más|Stay longer
Tu círculo íntimo, sin reloj*|Your inner circle, no clock*
7 días|7 days
30 días|30 days
24 horas|24 hours
Entran más|More people
Arma la reunión y que no se acabe**|Start the party and keep it going**
Acceso total|Full access
Tu sala más grande, avisos y KI extra***|Your biggest room, alerts and extra KI***
Tarjeta de crédito / débito|Credit / debit card
Link de pago Clip|Clip payment link
Transferencia SPEI|SPEI bank transfer
Desde tu banca móvil|From your banking app
Depósito en tienda|In-store deposit
Pago en efectivo|Cash payment
Muy pronto. Todavía no se cobra nada|Coming soon. Nothing is charged yet
Planes y membresías|Plans and memberships
Tu llave abre más.|Your key opens more.
Más gente, más tiempo, más noche.|More people, more time, more night.
Pruébala gratis**** Tus primeros 7 días incluyen los avisos de Suite Deluxe.|Try it free**** Your first 7 days include Suite Deluxe alerts.
Paga quien abre la sala. Tus invitados entran gratis.|The room opener pays. Your guests join free.
* Hasta 4 personas, 24 horas. ** Hasta 10 personas, 7 días. *** Hasta 20 personas, 30 días. **** Hasta 4 personas, 20 minutos. Precios en MXN, un solo pago; el pase se activa al confirmarlo.|* Up to 4 people, 24 hours. ** Up to 10 people, 7 days. *** Up to 20 people, 30 days. **** Up to 4 people, 20 minutes. Prices in MXN, one-time payment; the pass activates once payment is confirmed.
Quiero {}|I want {}
{}: no envíes pagos.|{}: do not send payments.
Este método todavía no está disponible.|This method is not available yet.
Se abre la página segura de Clip.|Clip's secure page will open.
Método de pago|Payment method
Al pagar aceptas los|By paying you accept the
Términos y reembolsos|Terms and refunds
Aviso de privacidad|Privacy notice
El pase se activa cuando confirmamos tu pago; no es inmediato.|The pass activates once we confirm your payment; it is not instant.
Ya pagué: enviar aviso|I paid: send notice
Procesar pago|Process payment
Paga con los datos mostrados y envía tu aviso.|Pay using the details shown and send your notice.
Aviso copiado. Envíalo con tu comprobante.|Notice copied. Send it with your receipt.
Me gusta|Like
Aplauso|Applause
Me encanta|Love it
Risa|Laugh
Salud|Cheers
Escenario Principal|Main stage
Cámaras de espectadores|Viewer cameras
Vista rápida|Quick view
Preparando transmisión privada…|Preparing private broadcast…
La señal permanece en negro hasta recibir el primer cuadro.|The screen stays black until the first frame arrives.
Escenario en espera|Stage waiting
Sin transmisión activa|No active broadcast
Una persona comparte pantalla a la vez|One person shares their screen at a time
EN VIVO|LIVE
Tocar para activar audio|Tap to turn on audio
Conexión inestable|Unstable connection
Cerrando sesión…|Signing out…
Sala finalizada|Room ended
Duración · {}|Duration · {}
Compartir enlace|Share link
Ir al inicio|Go to start
Abrir Centro de Transmisión|Open broadcast center
El participante salió · volviendo al chat de sala|Participant left · back to room chat
Cuadrícula|Grid
Destacado|Spotlight
Panorama|Panorama
Cuadrícula|Mosaic
Completa|Full
Orador|Speaker
Filas|Rows
Un momento|One moment
Responder|Reply
Un toque: botones · Dos: barra · Desliza: cambia la vista|One tap: buttons · Two: bar · Swipe: change view
Sin acceso a cámara ni micrófono · podrás participar en el chat en vivo.|No camera or mic access · you can still use the live chat.
Sin cámara ni micrófono disponible · podrás ver la llamada y usar el chat.|No camera or mic available · you can watch the call and use chat.
{} entró a la sala|{} joined the room
{} salió de la sala|{} left the room
{} envió una onda|{} sent a wave
{} te mandó un corazón|{} sent you a heart
Solicitud en sala de espera|Waiting room request
{} quiere entrar a tu sala|{} wants to join your room
Alguien|Someone
Nuevo mensaje|New message
Onda enviada|Wave sent
Onda enviada a la sala|Wave sent to the room
Tú|You
Antes de entrar|Before you join
Tu nombre en la sala|Your name in the room
Sala {}|Room {}
Clave de la sala (si tiene)|Room passcode (if any)
Cámara: {}|Camera: {}
Verificando…|Checking…
Apagar cámara|Turn camera off
Validando cámara…|Checking camera…
Reintentar cámara|Retry camera
Entrar a la sala|Join the room
Avisar a quienes ya estuvieron|Notify people who were here before
Esperando a que el anfitrión te deje entrar…|Waiting for the host to let you in…
Salir|Leave
No pudiste entrar a la sala.|You could not join the room.
Preparando pantalla compartida…|Preparing screen share…
{} está preparando su pantalla…|{} is preparing their screen…
Participante|Participant
Recibiendo señal de video en alta definición…|Receiving HD video…
EN ESPERA|WAITING
PANTALLA EN VIVO|LIVE SCREEN
Multimedia 720p|720p media
Pantalla compartida|Shared screen
Anterior|Previous
Siguiente|Next
Detener|Stop
Pausar|Pause
Reproducir|Play
Compartiendo tu pantalla|Sharing your screen
Sin cámaras de participantes activas.|No participant cameras on.
Esperando participantes en la sala…|Waiting for people to join…
Bloque {}|Block {}
Detener temporizador|Stop timer
Iniciado por {}|Started by {}
Quitar carta|Remove card
Sacada por {}|Drawn by {}
Cerrar encuesta|Close poll
Admitir|Admit
Rechazar|Decline
Pantalla|Screen
Transmitir|Broadcast
Invitar|Invite
Reacciones|Reactions
Actualizar la sala|Refresh the room
Ver participantes|View participants
Cuenta y app|Account and app
Mi perfil|My profile
Compartir e invitar|Share and invite
Ajustes de la sala y la pantalla|Room and screen settings
Micro|Mic
Cámara|Camera
Chat|Chat
Ajustes|Settings
Silenciar micrófono|Mute microphone
Activar micrófono|Unmute microphone
Detener cámara|Stop camera
Iniciar cámara|Start camera
Temporizador|Timer
Bajar mano|Lower hand
Levantar mano|Raise hand
Sesión finalizada|Session ended
Hasta pronto|See you soon
Saliste de la sala|You left the room
Sala terminada|Room ended
Escribe tu nombre (mínimo 2 letras)|Type your name (at least 2 letters)
Pantalla compartida detenida|Screen sharing stopped
Alguien más ya está transmitiendo|Someone else is already broadcasting
Compartiendo pantalla en alta definición|Sharing your screen in HD
No se pudo compartir pantalla|Could not share the screen
Encuesta enviada a la sala|Poll sent to the room
Temporizador de {} min iniciado|{} min timer started
¿Listos para pasar al siguiente punto?|Ready for the next item?
Listos|Ready
Necesito 2 min|I need 2 min
Selecciona videos o fotos compatibles|Choose compatible videos or photos
Código copiado|Code copied
Enlace copiado|Link copied
No se pudo copiar. Código: {}|Could not copy. Code: {}
Foto quitada|Photo removed
Modo silencio|Silent mode
Sonidos y avisos activados|Sounds and alerts on
Playlist local vaciada|Local playlist cleared
Multimedia local|Local media
Escenario liberado|Stage released
Escenario cedido|Stage handed over
Toca de nuevo para quitar a {}|Tap again to remove {}
Orientación horizontal|Landscape orientation
Orientación vertical|Portrait orientation
Orientación automática|Automatic orientation
Sala bloqueada|Room locked
Sala abierta|Room open
Sala de espera activa|Waiting room on
Entrada directa activa|Direct entry on
Nombre actualizado para próximas salas|Name updated for your next rooms
Salas de video privadas HD en spaceSUITE|Private HD video rooms on spaceSUITE
Subtítulos desactivados|Captions off
Subtítulos en vivo activados|Live captions on
Tiempo agotado en {}|Timed out: {}
Error en el motor de video|Video engine error
No se encontró el motor de video en la página.|The video engine was not found.
El video no respondió|Video did not respond
Conexión cerrada|Connection closed
Toca la pantalla para activar el sonido.|Tap the screen to turn on sound.
Cámara o micrófono no disponible en este navegador.|Camera or mic not available in this browser.
Permiso denegado para cámara o micrófono; conectado como espectador.|Camera or mic permission denied; connected as a viewer.
Sin señal: se envía al reconectar.|No signal: it will send when you reconnect.
{} silenció los micrófonos.|{} muted the microphones.
El anfitrión|The host
La sala ha finalizado.|The room has ended.
Otro participante está emitiendo.|Another participant is broadcasting.
{} te cedió el escenario de emisión.|{} gave you the stage.
No se pudo conectar. Sigo intentando…|Could not connect. Still trying…
No se pudo activar el micrófono.|Could not turn on the microphone.
Tu cámara permanece apagada mientras emites para priorizar el ancho de banda.|Your camera stays off while you broadcast to save bandwidth.
Otro participante ya está emitiendo en la sala.|Another participant is already broadcasting.
Solicitud reemplazada.|Request replaced.
Este navegador o dispositivo no soporta compartir pantalla.|This browser or device does not support screen sharing.
El escenario de emisión está ocupado.|The stage is busy.
Cámara desactivada durante emisión.|Camera off while broadcasting.
Solo se detectó una cámara activa en este dispositivo.|Only one camera was found on this device.
Sin conexión: el reporte no se envió.|No connection: the report was not sent.
Toca el botón de micrófono o cámara para volver a encender.|Tap the mic or camera button to turn it back on.
Compartir|Share
Correo|Email
Comparte spaceSUITE.|Share spaceSUITE.
Acceso sujeto a tu aprobación.|Entry requires your approval.
Copiar enlace|Copy link
Enlace|Link
Código|Code
Clave|Passcode
Libre|Open
Copiar clave|Copy passcode
Te invito a mi sala en spaceSUITE Código: {} Clave: {} Entra directo: {}|Join my room on spaceSUITE Code: {} Passcode: {} Direct link: {}
Te invito a mi sala en spaceSUITE|Join my room on spaceSUITE
Fotos para redes|Social photos
Sale la marcada al compartir el enlace. Se recorta al centro (horizontal). Solo adultos.|The selected one appears when the link is shared. Cropped to center (landscape). Adults only.
Subiendo…|Uploading…
Subir foto|Upload photo
Foto para redes|Social photo
Borrar|Delete
En uso|In use
Usar|Use
Ahora sale la imagen original.|The original image is now shown.
Usar la original|Use original
Sesión sin token de administrador.|No admin session.
No se pudieron cargar las métricas.|Metrics could not load.
Error de red al consultar el servidor.|Network error reaching the server.
Listo|Done
No se pudo|Could not do it
Error de conexión|Connection error
No se pudo leer la foto|Could not read the photo
Vetar a {}? Sale de la sala y no podrá volver a entrar.|Ban {}? They will be removed and cannot rejoin.
Persona vetada|Person banned
Veto quitado|Ban lifted
Reporte descartado|Report dismissed
No se pudo ejecutar la acción|Action failed
Acción aplicada|Action applied
No se pudo actualizar el usuario|Could not update the user
Usuario actualizado|User updated
Dar pase de {} día(s) a {}?|Give a {}-day pass to {}?
Quitar el pase a {}?|Remove {}'s pass?
Pase activado|Pass activated
Pase quitado|Pass removed
Escribe el nombre (mínimo 2 letras)|Enter the name (at least 2 letters)
Escribe el nombre (mínimo 2 letras).|Enter the name (at least 2 letters).
Escribe un correo válido|Enter a valid email
La contraseña requiere 8+ caracteres con letras y números|Password needs 8+ characters with letters and numbers
No se pudo crear la cuenta|Could not create the account
Usuario|User
Tiempo real|Real time
Actualizar|Update
Salas|Rooms
En línea|Online
Cuentas|Accounts
Salas ({})|Rooms ({})
Cuentas ({})|Accounts ({})
Reportes ({})|Reports ({})
Registro|Log
Marca|Brand
Icono App (512px)|App icon (512px)
Icono Adaptable|Adaptive icon
Perfil Redes|Social profile
Enlace y WhatsApp|Link and WhatsApp
Banner Cabecera|Header banner
Publicación X|X post
Descargar|Download
Cargando…|Loading…
Sin salas activas.|No active rooms.
Sala de espera|Waiting room
Cerrar sala|Close room
Cerrada|Locked
Desbloquear|Unlock
Bloquear|Lock
Espera ON|Waiting ON
Contraseña (8+)|Password (8+)
Crear|Create
Nueva cuenta|New account
Pase|Pass
Quitar|Remove
Verificar|Verify
Quitar Admin|Remove admin
Hacer Admin|Make admin
Sin reportes.|No reports.
Quitar veto|Lift ban
Vetar|Ban
Descartar|Dismiss
Sin eventos.|No events.
Vista: {}|View: {}
Muy pronto. Todavía no se cobra nada.|Coming soon. Nothing is charged yet.
{} de {}|{} of {}
Borrar esta foto?|Delete this photo?
Así se ven tus mensajes|This is how your messages look
Tamaño de texto|Text size
Color de tus burbujas|Your bubble color
Vista previa flotante|Floating preview
Chico|Small
Normal|Normal
Grande|Large
Minimizar chat|Minimize chat
Ajustes del chat|Chat settings
Cerrar chat|Close chat
Mensaje|Message
Mensaje para toda la sala|Message to the whole room
Enviar|Send
↓ Mensajes nuevos|↓ New messages
Sala|Room
Chat privado con {}.|Private chat with {}.
Aún no hay mensajes.|No messages yet.
Mensaje eliminado|Message deleted
{} está escribiendo…|{} is typing…
{} y {} están escribiendo…|{} and {} are typing…
{} personas están escribiendo…|{} people are typing…
¿Seguro que deseas salir de la sala?|Are you sure you want to leave the room?
Puedes salir y dejar la sala abierta, o cerrarla para todos.|You can leave it open, or close it for everyone.
Tu cuenta sigue con la sesión iniciada.|You stay signed in.
Puedes volver a entrar con el enlace.|You can rejoin with the link.
Salir y dejar la sala abierta|Leave and keep the room open
Cerrar sala para todos|Close room for everyone
Emisión|Broadcast
Compartir Pantalla|Share screen
Ventana, app o pantalla HD|Window, app or HD screen
Playlist Multimedia|Media playlist
Videos y fotos locales|Videos and photos on your phone
Agregar archivos|Add files
INICIANDO|STARTING
LISTO|READY
En uso por {}|In use by {}
Transmitiendo en escenario|Broadcasting on stage
Pantalla o archivos locales|Screen or local files
Escenario ocupado.|Stage busy.
Retomar|Resume
Detener pantalla|Stop screen share
Compartir ahora|Share now
Vaciar|Clear
Eliminar|Delete
Foto|Photo
Video|Video
Sin archivos en playlist.|No files in the playlist.
Bucle|Loop
Progreso|Progress
Detener emisión|Stop broadcast
Cambiar a playlist|Switch to playlist
Emitir Playlist|Broadcast playlist
Sala llena|Room full
Enlace o código|Link or code
Emitiendo|Broadcasting
Anfitrión|Host
Escenario|Stage
Quitar escenario|Remove from stage
Dar escenario|Give stage
Sacar|Remove
Sacar de la sala|Remove from room
Reportar|Report
Reportar a {}|Report {}
Solo lo ve la administración. La otra persona no recibe aviso.|Only the admins see it. The other person is not notified.
Parece menor de 18|Looks under 18
Acoso o insultos|Harassment or insults
Graba o captura sin permiso|Records or captures without permission
Estafa o publicidad|Scam or advertising
Otro motivo|Other reason
Vista y Pantalla|View and screen
Modo de sala|Room mode
Orientación|Orientation
Ajuste de video|Video fit
Voltear cámara|Flip camera
Auto|Auto
Completo|Fit
Llenar|Fill
Trasera|Back
Frontal|Front
Administración|Admin
Bloquear sala|Lock room
Quiere entrar|Wants to join
No|No
Liberar escenario|Free the stage
Abierta|Open
Aprobación manual|Manual approval
Entrada directa|Direct entry
En esta sala|In this room
Micrófono|Microphone
Pedir la palabra|Ask to speak
Quitar foto|Remove photo
Vuelves a la S|Back to the S
Te escuchan|They hear you
En silencio|Muted
Te ven|They see you
Tu mano está arriba|Your hand is up
Levanta la mano|Raise your hand
Sin foto|No photo
Anfitrión ({})|Host ({})
Modo de vista|View mode
Llenar el cuadro|Fill the frame
Se ve completo|Full picture
Sin franjas|No bars
Se ve sin bordes negros|No black borders
Modo espejo|Mirror mode
Solo cambia cómo te ves tú|Only changes how you see yourself
Usando la trasera|Using back camera
Usando la frontal|Using front camera
Ambiente|Ambience
Subtítulos|Captions
Lo que se dice, en texto|What is said, as text
Envía una a toda la sala|Send one to the whole room
Tu sala · {}|Your room · {}
Participantes|Participants
WhatsApp, Telegram, X y más|WhatsApp, Telegram, X and more
Quien lo abra entra a esta sala|Anyone who opens it joins this room
Copiar código|Copy code
Pantalla, videos o fotos|Screen, videos or photos
Sonido y conexión|Sound and connection
Reconectar cámara y micrófono|Reconnect camera and mic
Si dejaron de verte u oírte|If they stopped seeing or hearing you
Prueba de sonido|Sound test
Nadie esperando|No one waiting
Aquí aparece quien pida entrar|Join requests appear here
Puerta|Door
Tú apruebas cada entrada|You approve each entry
Cerrar la puerta|Lock the door
Nadie más puede entrar|No one else can join
Moderar participantes|Moderate participants
Dar escenario o sacar a alguien|Give the stage or remove someone
Detiene la transmisión actual|Stops the current broadcast
Cerrar la sala para todos|Close the room for everyone
Te pide confirmar|Asks you to confirm
Ajustes de la sala|Room settings
Esta sala|This room
Solo cambia esta sala.|Only changes this room.
La app|The app
Se queda igual en cualquier sala.|Stays the same in every room.
Salas, cuentas y reportes|Rooms, accounts and reports
Más opciones|More options
Tu pantalla, tu sala y quién entra.|Your screen, your room and who gets in.
App|App
Cuenta|Account
Avisos|Alerts
Aplicación|Application
Actualizar app|Update app
Versión {}|Version {}
Panel del dueño|Owner panel
Perfiles MEN|MEN profiles
Aprobar, cobrar y quitar|Approve, charge and remove
Legal|Legal
Términos|Terms
Reglas de uso, +18|Rules of use, 18+
Qué se guarda y qué no|What is stored and what is not
Tu cuenta|Your account
Entraste como invitado|You joined as a guest
Sesión iniciada|Signed in
Sin cuenta, solo esta sala|No account, this room only
Nombre, foto y cómo te ven|Name, photo and how others see you
Solo tu cuenta, sigues en la sala|Only your account, you stay in the room
Lo que se queda contigo en cualquier sala.|What stays with you in any room.
Invitar amigos|Invite friends
Activado ✓|Active ✓
Escribe a KI…|Message KI…
Enviar mensaje|Send message
Compañero Oficial|Official companion
Qué onda, qué gusto que estés aquí. Soy KI. Escríbeme como te salga, sin prisa y sin preocuparte por decirlo bien. Te acompaño.|Hey, great to have you here. I'm KI. Write however it comes out, no rush and no need to say it perfectly. I'm with you.
Te leo con calma…|Reading carefully…
Todo listo en tu sala. Cuentas conmigo para cualquier función dentro de la sala.|All set in your room. Count on me for anything inside the room.
Aquí estoy contigo. Hubo un leve parpadeo de red pero tu sala sigue protegida.|I'm here. There was a brief network blip but your room is still protected.
Espectador|Viewer
Retirar escenario|Remove from stage
Ceder escenario|Hand over stage
Enviar una onda|Send a wave
Cámara no disponible en este navegador|Camera not available in this browser
Permiso de cámara denegado|Camera permission denied
Cancelar cámara|Cancel camera
Tomar foto|Take photo
Sube o toma una foto, arrastra para encuadrar y aplica filtro.|Upload or take a photo, drag to frame it and apply a filter.
Elige o toma una foto|Choose or take a photo
Capturar foto|Capture photo
Elegir imagen|Choose image
Acercar / Encuadrar|Zoom / frame
Arrastra la foto|Drag the photo
Filtro|Filter
Guardar foto|Save photo
Foto guardada|Photo saved
Foto eliminada|Photo deleted
Sí|Yes
Tu micrófono capta voz|Your mic picks up voice
Tu voz se envía|Your voice is being sent
Te llega voz|You are receiving voice
Tu bocina está activa|Your speaker is on
Hablen los dos y toma captura. Toca aquí para cerrar.|Both speak and take a screenshot. Tap here to close.
Alma de la sala|Soul of the room
Rey de la noche|King of the night
Favorito|Favorite
Leyenda|Legend
Español|Spanish
Inglés|English
Portugués|Portuguese
Francés|French
Italiano|Italian
Alemán|German
¡Hola a todos!|Hi everyone!
Ahora regreso|Be right back
¿Me escuchan?|Can you hear me?
Abrir KI|Open KI
Frases|Phrases
Traducir|Translate
Insignia|Badge
Mostrar|Show
Preguntar|Ask
Expulsar|Remove
Habla y aquí aparece tu mensaje|Speak and your message appears here
Hablar|Speak
Nueva frase|New phrase
Frases guardadas|Saved phrases
Borrar frase|Delete phrase
Escribe o pega un texto|Type or paste text
Idioma|Language
Enviar traducción|Send translation
El texto se traduce con un servicio externo gratuito (MyMemory).|Text is translated by a free external service (MyMemory).
Dar insignia|Give badge
Para quién|For whom
Cuando entre alguien más podrás darle una insignia.|When someone else joins you can give them a badge.
✦ INSIGNIA «{}» para {}|✦ BADGE «{}» for {}
Enviado al chat|Sent to chat
Traduciendo…|Translating…
El texto ya está en ese idioma. Elige otro y vuelve a tocar Traducir.|The text is already in that language. Pick another and tap Translate again.
sin traducción|no translation
No se pudo traducir ahora. Intenta más tarde.|Could not translate now. Try again later.
Este teléfono no permite dictar aquí. Usa el micrófono de tu teclado.|This phone cannot dictate here. Use your keyboard's mic.
No pude escucharte. Toca Hablar o usa el micrófono de tu teclado.|I could not hear you. Tap Speak or use your keyboard's mic.
Hay una versión nueva · Toca para actualizar|New version available · Tap to update
Actualizando…|Updating…
Inicio de SPACE SUITE|SPACE SUITE start
SPACE SUITE – Salas de video privadas y grupales|SPACE SUITE – Private and group video rooms
SALAS DE VIDEO PRIVADAS · SOLO +18|PRIVATE VIDEO ROOMS · 18+ ONLY
ENTRAR →|ENTER →
INSTALAR|INSTALL
INVITAR|INVITE
CERRAR SESIÓN|SIGN OUT
Solo +18 ·|18+ only ·
Tengo 18 años o más. Leí y acepto los|I am 18 or older. I have read and accept the
y el|and the
CONTINUAR|CONTINUE
Tú abres la puerta.|You open the door.
Tu llave al acceso privado|Your key to private access
Abriste la sala en otra pestaña.|You opened the room in another tab.
Acceso restringido a cuentas principales.|Restricted to owner accounts.
Actualiza la app para entrar a la sala.|Update the app to join the room.
Ahora se entra con Google.|Sign-in is now with Google.
Demasiados intentos de video. Espera un momento.|Too many video attempts. Wait a moment.
El anfitrión bloqueó el acceso a esta sala.|The host locked this room.
El anfitrión bloqueó la sala.|The host locked the room.
El anfitrión cerró la sala.|The host closed the room.
El reporte ya no existe.|That report no longer exists.
Escribe un correo electrónico válido.|Enter a valid email address.
La clave de esta sala no coincide.|The room passcode does not match.
La contraseña necesita 8+ caracteres con letras y números.|Password needs 8+ characters with letters and numbers.
La foto no es válida.|The photo is not valid.
La foto pesa demasiado.|The photo is too large.
La sala fue cerrada por el administrador.|The room was closed by the admin.
La sala fue cerrada.|The room was closed.
La sala ya no está activa.|The room is no longer active.
No puedes quitar tu propio acceso principal.|You cannot remove your own owner access.
No se pudo comprobar tu cuenta de Google.|Your Google account could not be verified.
No se puede vetar a un administrador.|An admin cannot be banned.
No tienes el turno de emisión.|It is not your turn to broadcast.
Otro participante ya está emitiendo en este momento.|Another participant is broadcasting right now.
Para abrir una sala, vuelve a iniciar sesión.|To open a room, sign in again.
Participante no activo en la sala.|Participant is not active in the room.
Primero entra a la sala|Join the room first
Quedan 3 minutos de tu Suite One.|3 minutes left in your Suite One.
Sesión inválida o correo sin verificar.|Invalid session or unverified email.
Sesión no válida.|Invalid session.
Solo el anfitrión puede hacer eso.|Only the host can do that.
Solo el emisor activo puede actualizar la transmisión.|Only the active broadcaster can update it.
Usuario no encontrado.|User not found.
Ya existe una cuenta registrada con ese correo.|An account with that email already exists.
La sala alcanzó el límite máximo de {} participantes.|The room reached its limit of {} participants.
Máximo {} fotos. Borra una.|Maximum {} photos. Delete one.
Activar avisos|Turn on alerts
Avisos activados|Alerts on
Avisos apagados|Alerts off
Permite las notificaciones en tu teléfono|Allow notifications on your phone
No se pudieron activar los avisos|Alerts could not be turned on
Este navegador no permite avisos|This browser does not support alerts
En iPhone: primero instala la app en tu pantalla de inicio|On iPhone: first install the app on your home screen
Enlace de la sala copiado|Room link copied
{} entró|{} joined
24 horas · hasta 4: tu círculo íntimo|24 hours · up to 4: your inner circle
7 días · hasta 10: entran más|7 days · up to 10: more people
30 días · hasta 20 y KI extra|30 days · up to 20 and an extra KI
Perfiles solo para mayores de 18|Profiles for adults 18+ only
Tu llave abre la noche|Your key opens the night
Tú abres la sala y tus invitados entran gratis. Un solo pago, sin cobros automáticos.|You open the room and your guests get in free. One payment, no automatic charges.
Tu círculo íntimo: hasta 4, 24 horas|Your inner circle: up to 4, 24 hours
Que entren más: hasta 10, 7 días|Room for more: up to 10, 7 days
La noche completa: hasta 20, 30 días y KI extra|The full night: up to 20, 30 days and an extra KI
Elegir mi llave|Choose my key
Este espacio es para ti: tu foto, tu nombre y tu contacto. Solo mayores de 18. Perfiles de ejemplo.|This space is for you: your photo, your name and your contact. Adults 18+ only. Sample profiles.
Entrar a MEN|Enter MEN
Precio de lanzamiento hasta el 28 de enero. Después: One $109, X $159 y Deluxe $229.|Launch price through January 28. Then: One $109, X $159 and Deluxe $229.
Videomensaje|Video message
Cápsula|Capsule
Cerrar foto|Close photo
Reproducir videomensaje|Play video message
Cámara del chat|Chat camera
Capturar|Capture
Repetir|Retake
Enviar de la galería|Send from gallery
Abrir cámara|Open camera
Seda|Silk
Hora dorada|Golden hour
Estudio|Studio
Cobalto|Cobalt
Tinta|Ink
Cristal|Glass
Perla|Pearl
Línea|Line
Estilo del chat|Chat style
Enviando…|Sending…
Enviando {}%|Sending {}%
Grabando 0:{} · toca para terminar|Recording 0:{} · tap to finish
Permite la cámara en tu teléfono, o envía desde la galería.|Allow the camera on your phone, or send from your gallery.
Este teléfono no permite grabar aquí. Envíalo desde la galería.|This phone can't record here. Send it from your gallery.
Sin micrófono: se graba sin sonido.|No microphone: recording without sound.
Pesa demasiado. El máximo son 16 MB (cerca de un video corto).|Too large. The maximum is 16 MB (about a short video).
No se pudo abrir esa foto.|That photo could not be opened.
Ese formato no se puede enviar.|That format can't be sent.
Ese archivo no se puede enviar.|That file can't be sent.
No se pudo enviar.|Could not send.
Se cortó el envío. Intenta otra vez.|The upload was cut off. Try again.
Sin señal. Intenta otra vez.|No signal. Try again.
Enviaste mucho seguido. Espera un minuto.|You sent too much at once. Wait a minute.
Privado a {}|Private to {}
{} activa · {} días|{} active · {} days
{} activa · {} horas|{} active · {} hours
{} activa · menos de 1 hora|{} active · less than 1 hour
Tu plan está activo|Your plan is active
Te quedan|Time left
Vence|Expires
Tu sala admite|Your room holds
hasta {} personas|up to {} people
{} días|{} days
{} horas|{} hours
menos de 1 hora|less than 1 hour
Cómo actualizar la app|How to update the app
Toca Actualizar app.|Tap Update app.
Si no ves cambios, cierra la app por completo y ábrela otra vez.|If you don't see changes, close the app completely and open it again.
Entra con Google usando el correo de arriba.|Sign in with Google using the email above.
Actualizar app · v{}|Update app · v{}
Pedir ayuda|Get help
Esta cuenta recibió un plan hace menos de 10 minutos. ¿Sumar OTRO de todos modos?|This account got a plan less than 10 minutes ago. Add ANOTHER one anyway?
Clave de invitación|Invitation key
Nueva clave|New key
Caduca a las {}|Expires at {}
Caducó: pulsa Nueva clave|Expired: tap New key
La anterior deja de servir ya|The previous one stops working now
Clave nueva lista|New key ready
La clave de esta sala caducó. Pide una nueva al anfitrión.|This room's key expired. Ask the host for a new one.
Precio MXN|Price MXN
Precio|Price
Hasta 10|Up to 10
Hasta 20|Up to 20
Compartir esta sala|Share this room
Volver a entrar a esta sala|Rejoin this room
Ventana flotante|Floating window
Ventana flotante del video|Floating video window
Tu navegador no muestra ventana flotante|Your browser can't show a floating window
Aún no hay video para mostrar|There's no video to show yet
No se pudo abrir la ventana flotante|Couldn't open the floating window
`;
export const PAIRS = T.trim().split('\n').map((l) => l.split('|'));
