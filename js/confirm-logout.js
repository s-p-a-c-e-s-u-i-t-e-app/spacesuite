// Pregunta antes de cerrar la sesión de la cuenta. Devuelve true solo si se confirma.
export function confirmLogout() {
  if (document.querySelector('.ss-confirm')) return Promise.resolve(false);
  const box = document.createElement('div');
  box.className = 'ss-confirm';
  box.innerHTML = `
    <div role="alertdialog" aria-modal="true" aria-labelledby="ss-confirm-t">
      <p id="ss-confirm-t">¿Seguro que deseas cerrar sesión?</p>
      <button type="button" data-no>Cancelar</button>
      <button type="button" data-yes>Cerrar sesión</button>
    </div>`;
  document.body.appendChild(box);
  box.querySelector('[data-no]').focus();
  return new Promise((resolve) => {
    box.addEventListener('click', (e) => {
      const yes = Boolean(e.target.closest('[data-yes]'));
      if (!yes && e.target !== box && !e.target.closest('[data-no]')) return;
      box.remove();
      resolve(yes);
    });
  });
}
