// "Mi plan": lo que la persona pagó, cuánto le queda y cómo actualizar la app
import { APP_VERSION, updateApp } from './update.js';

const SEEN = 'spacesuite_plan_visto';
const nameOf = (peers) => (peers >= 20 ? 'Suite Deluxe' : peers >= 10 ? 'Suite X' : 'Suite One');
const leftOf = (until) => {
  const h = Math.ceil((until - Date.now()) / 3_600_000);
  return h > 24 ? `${Math.ceil(h / 24)} días` : h > 1 ? `${h} horas` : 'menos de 1 hora';
};
const active = (u) => Number(u?.pass?.until) > Date.now();

export const planButton = (u) =>
  active(u)
    ? `<button type="button" class="ss-miplan" data-act="mi-plan">${nameOf(u.pass.peers)} activa · ${leftOf(u.pass.until)}</button>`
    : '';

export const closePlan = () => document.getElementById('ss-miplan')?.remove();

export function openPlan(u) {
  if (!active(u)) return;
  closePlan();
  const box = document.createElement('div');
  box.id = 'ss-miplan';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div><h2>Tu plan está activo</h2><h3>${nameOf(u.pass.peers)}</h3>
    <dl><dt>Cuenta</dt><dd data-mail></dd><dt>Te quedan</dt><dd>${leftOf(u.pass.until)}</dd>
    <dt>Vence</dt><dd>${new Date(u.pass.until).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'es-MX', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}</dd>
    <dt>Tu sala admite</dt><dd>hasta ${Number(u.pass.peers)} personas</dd></dl>
    <h4>Cómo actualizar la app</h4>
    <ol><li>Toca Actualizar app.</li><li>Si no ves cambios, cierra la app por completo y ábrela otra vez.</li><li>Entra con Google usando el correo de arriba.</li></ol>
    <button type="button" class="p" data-u>Actualizar app · v${APP_VERSION}</button>
    <a href="mailto:hola.spacesuite@protonmail.com?subject=Ayuda%20con%20mi%20plan">Pedir ayuda</a>
    <button type="button" data-x>Cerrar</button></div>`;
  box.querySelector('[data-mail]').textContent = u.email;
  box.querySelector('[data-u]').addEventListener('click', updateApp);
  box.querySelector('[data-x]').addEventListener('click', closePlan);
  document.body.appendChild(box);
}

// Se abre solo una vez por cada activación o renovación
export function announcePlan(u) {
  if (!active(u)) return;
  const key = `${u.email}:${u.pass.until}`;
  try {
    if (localStorage.getItem(SEEN) === key) return;
    localStorage.setItem(SEEN, key);
  } catch {
    return;
  }
  openPlan(u);
}
