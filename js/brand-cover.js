// Identidad spaceSUITE sobre una portada de 1200x630
const S = 'M240 87 L225 89 L220 91 L214 91 L193 98 L172 110 L154 127 L148 135 L140 151 L140 155 L138 158 L135 171 L134 194 L137 212 L142 227 L149 239 L160 251 L172 260 L190 269 L196 270 L211 276 L216 276 L235 282 L245 283 L257 287 L273 290 L294 300 L302 308 L306 316 L307 330 L305 338 L297 350 L283 359 L268 362 L246 362 L232 359 L223 355 L211 344 L206 335 L202 314 L199 310 L134 310 L130 316 L130 327 L134 349 L141 367 L151 382 L164 395 L172 401 L190 411 L215 419 L247 423 L268 423 L297 419 L317 413 L344 398 L359 384 L368 371 L373 361 L378 344 L380 332 L380 309 L376 288 L372 278 L359 259 L337 242 L323 235 L303 228 L299 228 L256 216 L247 215 L227 208 L216 200 L209 189 L208 175 L210 168 L215 160 L227 151 L246 146 L261 146 L280 151 L293 161 L299 172 L302 189 L305 193 L308 194 L368 194 L373 190 L374 180 L370 156 L363 139 L355 127 L336 109 L319 99 L296 91 L269 87Z';

export const HEADLINES = {
  app: 'Tu Suite. Tú abres la puerta.',
  sala: 'Te esperan en mi Suite.',
  native: 'Ven a mi Suite.',
  wa: 'Te mandé mi llave.',
  tg: 'Entra a mi Suite.',
  x: 'Salas privadas. Tú decides.',
  mail: 'Tu invitación privada.',
  reddit: 'Video privado, a tu manera.',
  copy: 'Aquí está tu enlace.',
  qr: 'Escanea y entra.',
};

function mark(ctx, x, y, height) {
  const k = height / 336;
  ctx.save();
  ctx.translate(x - 130 * k, y - 87 * k);
  ctx.scale(k, k);
  ctx.fillStyle = '#fff';
  ctx.fill(new Path2D(S));
  ctx.restore();
}

function lines(ctx, text, width) {
  const out = [''];
  for (const word of text.split(' ')) {
    const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width > width && out.at(-1)) out.push(word);
    else out[out.length - 1] = next;
  }
  return out.slice(0, 3);
}

// Fondo propio cuando no hay foto: luz cobalto y la S en cristal
export function brandBackground(ctx) {
  ctx.fillStyle = '#02040d';
  ctx.fillRect(0, 0, 1200, 630);
  const g = ctx.createRadialGradient(930, 290, 20, 930, 290, 560);
  g.addColorStop(0, 'rgba(31,63,209,0.6)');
  g.addColorStop(1, 'rgba(31,63,209,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.save();
  ctx.translate(930, 300);
  ctx.rotate(-0.12);
  ctx.beginPath();
  ctx.roundRect(-190, -190, 380, 380, 86);
  const glass = ctx.createLinearGradient(-190, -190, 190, 190);
  glass.addColorStop(0, 'rgba(120,150,255,0.22)');
  glass.addColorStop(1, 'rgba(10,18,60,0.35)');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(110,140,255,0.6)';
  ctx.stroke();
  mark(ctx, -97, -126, 252);
  ctx.restore();
}

export function brandOverlay(ctx, headline, withPhoto) {
  if (withPhoto) {
    const g = ctx.createLinearGradient(0, 0, 850, 0);
    g.addColorStop(0, 'rgba(2,4,13,0.94)');
    g.addColorStop(0.55, 'rgba(2,4,13,0.7)');
    g.addColorStop(1, 'rgba(2,4,13,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1200, 630);
  }
  mark(ctx, 72, 64, 62);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#9db0ff';
  ctx.font = '500 25px system-ui, sans-serif';
  let x = 144;
  for (const ch of 'SPACE SUITE') {
    ctx.fillText(ch, x, 105);
    x += ctx.measureText(ch).width + 9;
  }
  ctx.font = '600 68px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  const rows = lines(ctx, headline, 600);
  rows.forEach((row, i) => ctx.fillText(row, 72, 470 - (rows.length - 1 - i) * 80));
  ctx.fillStyle = '#4f6be0';
  ctx.fillRect(72, 505, 96, 4);
  ctx.fillStyle = '#b9c3e6';
  ctx.font = '400 27px system-ui, sans-serif';
  ctx.fillText('Salas de video privadas · +18', 72, 562);
}
