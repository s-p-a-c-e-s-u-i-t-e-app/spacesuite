// Mide la barra de botones (cambia con el tamaño de pantalla) para que ninguna ventana se le encime.
// Deja la medida en la variable CSS --dockh.
export function watchDock() {
  let pending = false;
  const measure = () => {
    pending = false;
    liftNames();
    const dock = document.getElementById('dock');
    if (!dock || !dock.offsetHeight) return;
    const value = `${Math.ceil(window.innerHeight - dock.getBoundingClientRect().top)}px`;
    const root = document.documentElement.style;
    if (root.getPropertyValue('--dockh') !== value) root.setProperty('--dockh', value);
  };
  const later = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(measure);
  };
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  // La fila de vistas se oculta y vuelve cambiando la clase de body.
  new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
  later();
}

// Un nombre que quede debajo de la fila de vistas sube justo lo necesario.
function liftNames() {
  const views = document.querySelector('#room-root .ss-views');
  const bar = views && getComputedStyle(views).visibility !== 'hidden' ? views.querySelector('.ss-seg')?.getBoundingClientRect() : null;
  document.querySelectorAll('#room-root .ss-ctile-name').forEach((name) => {
    const applied = Number(name.dataset.lift || 0);
    const r = name.getBoundingClientRect();
    const bottom = r.bottom + applied;
    const hit = bar && r.left < bar.right && r.right > bar.left && bottom > bar.top && bottom - r.height < bar.bottom;
    const lift = hit ? Math.ceil(bottom - bar.top + 4) : 0;
    if (lift === applied) return;
    name.dataset.lift = String(lift);
    name.style.translate = lift ? `0 -${lift}px` : '';
  });
}
