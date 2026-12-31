// Idioma ES / EN. Español es el original; en inglés se traducen los textos conocidos al dibujarse.
import { PAIRS } from './i18n-en.js';

const KEY = 'spacesuite_lang';
let lang = 'es';
try { lang = localStorage.getItem(KEY) || 'es'; } catch (_) {}

// Banderas redondas: cada idioma lleva sus dos países
const round = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true" style="clip-path:circle(50%)">${body}</svg>`;
const MX = round('<path fill="#006847" d="M0 0h8v24H0z"/><path fill="#fff" d="M8 0h8v24H8z"/><path fill="#ce1126" d="M16 0h8v24h-8z"/><circle cx="12" cy="12" r="2.6" fill="#8a6d3b"/>');
const SPAIN = round('<path fill="#aa151b" d="M0 0h24v24H0z"/><path fill="#f1bf00" d="M0 6h24v12H0z"/><path fill="#aa151b" d="M6 9h4v4a2 2 0 0 1-4 0z"/>');
const stripes = [0, 1, 2, 3, 4, 5, 6].map((i) => `<path fill="#b22234" d="M0 ${(i * 48) / 13}h24v${24 / 13}H0z"/>`).join('');
const stars = [2.6, 6, 9.4].map((y) => [3.5, 7, 10.5].map((x) => `<circle cx="${x}" cy="${y}" r=".9" fill="#fff"/>`).join('')).join('');
const USA = round(`<path fill="#fff" d="M0 0h24v24H0z"/>${stripes}<path fill="#3c3b6e" d="M0 0h13v12.9H0z"/>${stars}`);
const UK = round('<path fill="#012169" d="M0 0h24v24H0z"/><path stroke="#fff" stroke-width="5" d="M0 0l24 24M24 0L0 24"/><path stroke="#c8102e" stroke-width="2" d="M0 0l24 24M24 0L0 24"/><path stroke="#fff" stroke-width="8" d="M12 0v24M0 12h24"/><path stroke="#c8102e" stroke-width="4.6" d="M12 0v24M0 12h24"/>');
const FLAG_ES = `<i>${MX}${SPAIN}</i>`;
const FLAG_EN = `<i>${USA}${UK}</i>`;

const EN = new Map(PAIRS.filter(([es]) => !es.includes('{}')));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Los patrones más específicos primero
const RULES = PAIRS.filter(([es]) => es.includes('{}'))
  .sort((a, b) => b[0].replaceAll('{}', '').length - a[0].replaceAll('{}', '').length)
  .map(([es, en]) => [new RegExp(`^${es.split('{}').map(esc).join('(.+?)')}$`), en]);
RULES.push([/ \(Tú\)/, ' (You)'], [/ · sin mic$/, ' · mic off']);
// Lo que escriben las personas no se traduce
const SKIP = 'script, style, textarea, .msg > span, .msg-quote, .sk-msg.user, [data-no-i18n]';

function one(t) {
  if (EN.has(t)) return EN.get(t);
  const parts = t.split(' · ');
  if (parts.length >= 2 && parts.every((x) => EN.has(x) || /^Suite (One|X|Deluxe)$/.test(x))) return parts.map((x) => EN.get(x) ?? x).join(' · ');
  for (const [re, to] of RULES) {
    const m = re.exec(t);
    if (!m) continue;
    if (!to.includes('{}')) return t.replace(re, to);
    let i = 0;
    return to.replace(/\{\}/g, () => { const g = m[++i] ?? ''; return EN.get(g) ?? g; });
  }
  return t;
}

function tr(s) {
  const t = String(s).replace(/\s+/g, ' ').trim();
  if (!t) return s;
  const out = one(t);
  return out === t ? s : s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
}

const ATTRS = ['placeholder', 'aria-label', 'title'];

function text(n) {
  const p = n.parentElement;
  if (!p || (p.closest(SKIP) && !p.closest('.msg-gone'))) return;
  const v = tr(n.nodeValue);
  if (v !== n.nodeValue) { p.dataset.es = n.nodeValue.trim(); n.nodeValue = v; }
}

function attrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && tr(v) !== v) el.setAttribute(a, tr(v));
  }
}

function apply(root) {
  if (root.nodeType === Node.TEXT_NODE) return text(root);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) text(n);
  if (root.matches('[placeholder], [aria-label], [title]')) attrs(root);
  root.querySelectorAll('[placeholder], [aria-label], [title]').forEach(attrs);
}

function addSwitch() {
  const host = document.getElementById('landing-screen');
  if (!host || document.getElementById('ss-lang')) return;
  const box = document.createElement('div');
  box.id = 'ss-lang';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Idioma / Language');
  box.dataset.noI18n = '';
  box.innerHTML = [['es', FLAG_ES, 'ES', 'Español'], ['en', FLAG_EN, 'EN', 'English']]
    .map(([k, flag, short, name]) => `<button type="button" data-lang="${k}" aria-pressed="${lang === k}" aria-label="${name}">${flag}<span>${short}</span></button>`)
    .join('');
  box.addEventListener('click', (e) => {
    const k = e.target.closest('[data-lang]')?.dataset.lang;
    if (!k || k === lang) return;
    try { localStorage.setItem(KEY, k); } catch (_) {}
    location.reload();
  });
  host.appendChild(box);
}

addSwitch();
if (lang === 'en') {
  document.documentElement.lang = 'en';
  document.title = tr(document.title);
  // Preguntas de confirmación y hoja de compartir del teléfono
  const ask = window.confirm.bind(window);
  window.confirm = (m) => ask(tr(m));
  if (navigator.share) {
    const share = navigator.share.bind(navigator);
    try { navigator.share = (d) => share(d?.text ? { ...d, text: tr(d.text) } : d); } catch (_) {}
  }
  apply(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(apply);
      else if (m.type === 'characterData') text(m.target);
      else attrs(m.target);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
