// Arma la carpeta lista para subir a Cloudflare Pages desde el panel (www/)
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import { cpSync, rmSync, mkdirSync } from 'node:fs';

rmSync('www', { recursive: true, force: true });
mkdirSync('www/assets', { recursive: true });
for (const f of ['index.html', 'app.js', 'styles.css', 'manifest.webmanifest', 'favicon.ico', 'js']) cpSync(f, `www/${f}`, { recursive: true });
for (const f of ['favicon.ico', 'favicon.png', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'logo-icon.png', 'og-preview.png', 'og-preview.svg']) cpSync(`assets/${f}`, `www/assets/${f}`);
// La llave Súper Key responde con sus textos locales: la librería externa no se incluye
const sinGemini = {
  name: 'sin-gemini',
  setup(b) {
    b.onResolve({ filter: /^@google\/genai$/ }, () => ({ path: 'genai', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const GoogleGenAI = undefined;' }));
  },
};
await build({ plugins: [sinGemini], entryPoints: ['workers/app.ts'], outfile: 'www/_worker.js', bundle: true, format: 'esm', target: 'es2022', platform: 'neutral', external: ['cloudflare:*', 'node:*'] });
