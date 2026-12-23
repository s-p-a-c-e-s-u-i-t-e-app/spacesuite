// Arma la carpeta lista para subir a Cloudflare Pages desde el panel (www/)
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';

rmSync('www', { recursive: true, force: true });
mkdirSync('www/assets', { recursive: true });
for (const f of ['index.html', 'app.js', 'styles.css', 'manifest.webmanifest', 'sw.js', 'version.json', 'favicon.ico', 'js']) {
  if (existsSync(f)) cpSync(f, `www/${f}`, { recursive: true });
}
for (const f of ['favicon.ico', 'favicon.png', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'logo-icon.png', 'og-preview.png', 'og-preview.svg', 'og-spacesuite-v2.png', 'brand']) {
  if (existsSync(`assets/${f}`)) cpSync(`assets/${f}`, `www/assets/${f}`, { recursive: true });
}
if (existsSync('_worker.js')) {
  cpSync('_worker.js', 'www/_worker.js');
}
