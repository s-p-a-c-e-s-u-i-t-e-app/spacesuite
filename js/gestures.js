// Cerrar y regresar como se espera: deslizar, tocar fuera o Esc (además de la X y del botón atrás).
const PANELS = '.sheet, .sk-sheet, .pk, #studio-hud, .ss-fan, #chatp, #skb, .ss-confirm';
const KEEP = `${PANELS}, .ss-lightbox, .ss-shot, #dock, button, a, input, select, textarea, label, .toast`;

export function setupGestures(getCtrl) {
  const overlayOpen = () => {
    const c = getCtrl();
    if (!c) return false;
    return Boolean(
      document.querySelector('.ss-confirm') || c.sheet || c.studioOpen || c.fan || c.chatOpen || c.peekPeer || c.skBubble?.view,
    );
  };
  // En la portada, las pantallas que tienen "Volver" (llave, pago, código, entrar)
  const inSubScreen = () => {
    const c = getCtrl();
    return Boolean(c?.screen && c.screen !== 'home' && c.screen !== 'welcome');
  };
  const back = () => getCtrl()?.handleBack?.();

  // Tocar fuera de la ventana la cierra
  document.addEventListener(
    'click',
    (e) => {
      // Un botón que se acaba de redibujar ya no está en la página: no cuenta como "fuera"
      if (!e.target.isConnected || !overlayOpen() || e.target.closest(KEEP)) return;
      e.stopPropagation();
      back();
    },
    true,
  );

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (overlayOpen() || inSubScreen())) back();
  });

  // Deslizar hacia la derecha regresa; deslizar hacia abajo cierra la ventana
  let start = null;
  const scrolledDown = (el) => {
    for (; el && el !== document.body; el = el.parentElement) if (el.scrollTop > 0) return true;
    return false;
  };
  const scrollsSideways = (el) => {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  };
  document.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      start = e.touches.length === 1 && !e.target.closest('input, textarea, select')
        ? { x: t.clientX, y: t.clientY, el: e.target, top: !scrolledDown(e.target), side: scrollsSideways(e.target) }
        : null;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchend',
    (e) => {
      if (!start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      const { el, top, side } = start;
      start = null;
      const right = dx > 80 && dx > 2 * Math.abs(dy) && !side;
      const down = dy > 90 && dy > 2 * Math.abs(dx) && top && Boolean(el.closest(PANELS)) && !el.closest('#chatp');
      // Sobre un mensaje, deslizar es responder: no cierra el chat
      if ((right && !el.closest('[data-mid], .ss-lightbox, .ss-shot') && (overlayOpen() || inSubScreen())) || (down && overlayOpen())) back();
    },
    { passive: true },
  );
}
