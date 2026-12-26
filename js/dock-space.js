// Mide la barra de botones (cambia con el tamaño de pantalla) para que ninguna ventana se le encime.
// Deja la medida en la variable CSS --dockh.
export function watchDock() {
  let pending = false;
  const measure = () => {
    pending = false;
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
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
  later();
}
