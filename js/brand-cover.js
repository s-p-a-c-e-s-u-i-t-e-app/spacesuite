// Identidad spaceSUITE sobre una portada de 1200x630: la S y los iconos de la app, casi sin texto
import { iconCam, iconChat, iconInvite, iconLeave, iconMic, iconUsers, iconWave, iconBell, iconReaction } from './icons.js';

const S = 'M240 87 L225 89 L220 91 L214 91 L193 98 L172 110 L154 127 L148 135 L140 151 L140 155 L138 158 L135 171 L134 194 L137 212 L142 227 L149 239 L160 251 L172 260 L190 269 L196 270 L211 276 L216 276 L235 282 L245 283 L257 287 L273 290 L294 300 L302 308 L306 316 L307 330 L305 338 L297 350 L283 359 L268 362 L246 362 L232 359 L223 355 L211 344 L206 335 L202 314 L199 310 L134 310 L130 316 L130 327 L134 349 L141 367 L151 382 L164 395 L172 401 L190 411 L215 419 L247 423 L268 423 L297 419 L317 413 L344 398 L359 384 L368 371 L373 361 L378 344 L380 332 L380 309 L376 288 L372 278 L359 259 L337 242 L323 235 L303 228 L299 228 L256 216 L247 215 L227 208 L216 200 L209 189 L208 175 L210 168 L215 160 L227 151 L246 146 L261 146 L280 151 L293 161 L299 172 L302 189 L305 193 L308 194 L368 194 L373 190 L374 180 L370 156 L363 139 L355 127 L336 109 L319 99 L296 91 L269 87Z';

const line = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const solid = (d) => `<svg viewBox="0 0 24 24"><path fill="#fff" stroke="none" fill-rule="evenodd" d="${d}"/></svg>`;
const sliders = line('<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="8.5" cy="17" r="2.3"/>');
const upload = line('<path d="M12 15V3m-4.5 4.5L12 3l4.5 4.5M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>');

// La barra de la sala, en el mismo orden
const DOCK = () => [iconMic(), iconCam(), upload, iconChat(), sliders, iconLeave()];
// Un icono distinto para cada botón
const HERO = {
  app: () => iconCam(),
  sala: () => solid('M8 6a6 6 0 1 0 5.66 8H15v2.5h2.5V14H20v3h2.5v-6h-8.84A6 6 0 0 0 8 6zm0 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4z'),
  native: () => iconInvite(),
  wa: () => iconChat(),
  tg: () => iconWave(),
  x: () => iconUsers(),
  mail: () => iconBell(),
  reddit: () => iconReaction('heart'),
  copy: () => line('<path d="M9.5 8H8a4 4 0 0 0 0 8h1.5M14.5 8H16a4 4 0 0 1 0 8h-1.5M8.5 12h7"/>'),
  qr: () => line('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 20h2"/>'),
};

const images = new Map();
const toImage = async (svg) => {
  // Sin la raya de "apagado" del micro y la cámara; blanco y del mismo grosor
  const clean = svg
    .replace(/<path class="sl"[^>]*\/>/g, '')
    .replace(/ class="[^"]*"/g, '')
    .replace(' aria-hidden="true"', '')
    .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" color="#fff" ${svg.includes('fill="#fff"') ? '' : 'fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" '}`);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
  await img.decode();
  return img;
};

export async function loadBrandIcons() {
  if (images.has('dock')) return;
  const hero = await Promise.all(Object.entries(HERO).map(async ([key, svg]) => [key, await toImage(svg())]));
  hero.forEach(([key, img]) => images.set(key, img));
  images.set('dock', await Promise.all(DOCK().map(toImage)));
}

function mark(ctx, x, y, height) {
  const k = height / 336;
  ctx.save();
  ctx.translate(x - 130 * k, y - 87 * k);
  ctx.scale(k, k);
  ctx.fillStyle = '#fff';
  ctx.fill(new Path2D(S));
  ctx.restore();
}

// Fondo propio cuando no hay foto: luz cobalto y el icono del botón en cristal
export function brandBackground(ctx) {
  ctx.fillStyle = '#02040d';
  ctx.fillRect(0, 0, 1200, 630);
  const g = ctx.createRadialGradient(600, 270, 20, 600, 270, 620);
  g.addColorStop(0, 'rgba(31,63,209,0.62)');
  g.addColorStop(1, 'rgba(31,63,209,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1200, 630);
}

export function brandOverlay(ctx, slot, withPhoto) {
  if (withPhoto) {
    for (const [from, to] of [[0, 200], [630, 360]]) {
      const g = ctx.createLinearGradient(0, from, 0, to);
      g.addColorStop(0, 'rgba(2,4,13,0.9)');
      g.addColorStop(1, 'rgba(2,4,13,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, Math.min(from, to), 1200, Math.abs(to - from));
    }
  }
  mark(ctx, 56, 48, 62);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  ctx.font = '500 25px system-ui, sans-serif';
  let x = 126;
  for (const ch of 'SPACE SUITE') {
    ctx.fillText(ch, x, 89);
    x += ctx.measureText(ch).width + 9;
  }
  ctx.fillStyle = '#9db0ff';
  ctx.fillText('+18', 1100, 89);

  // Icono del botón: grande al centro, o chico sobre la foto
  const size = withPhoto ? 84 : 180;
  const cx = withPhoto ? 1102 : 600;
  const cy = withPhoto ? 400 : 290;
  ctx.beginPath();
  ctx.roundRect(cx - size * 0.82, cy - size * 0.82, size * 1.64, size * 1.64, size * 0.42);
  ctx.fillStyle = withPhoto ? 'rgba(2,4,13,0.55)' : 'rgba(120,150,255,0.14)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(110,140,255,0.65)';
  ctx.stroke();
  const hero = images.get(slot);
  if (hero) ctx.drawImage(hero, cx - size / 2, cy - size / 2, size, size);

  (images.get('dock') || []).forEach((icon, i) => ctx.drawImage(icon, 245 + i * 132, 520, 50, 50));
  ctx.fillStyle = '#4f6be0';
  ctx.fillRect(552, 596, 96, 4);
}
