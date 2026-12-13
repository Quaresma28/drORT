// Gera quadros soltos para conferencia: node render/snap.mjs 0 4.5 15.6 ... [--w 960 --h 540 --dir pasta]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const W = +opt('w', 960), H = +opt('h', 540), dir = opt('dir', path.join(root, 'out', 'snaps')), extra = opt('q', '');
fs.mkdirSync(dir, { recursive: true });
const times = args.map(Number);
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch { pw = req('playwright-core'); }
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log('[page]', m.text().slice(0, 300)); });
page.on('pageerror', e => console.log('[pageerror]', e.message));
const t0 = Date.now();
await page.goto(`${server.resolvedUrls.local[0]}?render&w=${W}&h=${H}&fps=60${extra}`);
await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 0, polling: 300 });
const err = await page.evaluate(() => window.__error); if (err) { console.log(err); process.exit(1); }
console.log('carregou em', (Date.now() - t0) / 1000, 's');
for (const t of times) {
  const s = Date.now();
  const b64 = await page.evaluate(t => { window.__renderFrame(Math.round(t * 60)); return document.getElementById('c').toDataURL('image/png').split(',')[1]; }, t);
  const f = path.join(dir, `t${t.toFixed(2).padStart(6, '0')}.png`);
  fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  console.log(f, ((Date.now() - s) / 1000).toFixed(2) + 's');
}
await browser.close(); await server.close();
