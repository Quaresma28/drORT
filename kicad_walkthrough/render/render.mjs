// Exporta a cena quadro a quadro (nao e gravacao de tela): para cada quadro i, a pagina calcula
// a cena em t = i/fps, renderiza e devolve o PNG. Depois o ffmpeg monta o MP4.
//
// Uso:
//   npm run render                       -> 1920x1080, 60 fps, cena inteira, gera out/kicad_walkthrough.mp4
//   npm run render -- --from 600 --to 700   (so um trecho; os PNG ficam em out/frames)
//   npm run render -- --ss 2             (supersampling 2x: renderiza em 3840x2160 e reduz; mais bonito, mais lento)
//   npm run render -- --encode-only      (so junta os PNG que ja existem)
// Os quadros ja renderizados sao pulados (da para parar e continuar depois).
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const flag = k => args.includes('--' + k);
const W = +arg('w', 1920), H = +arg('h', 1080), FPS = +arg('fps', 60), SS = +arg('ss', 1);
const OUT = path.resolve(root, arg('out', 'out'));
const FR = path.join(OUT, 'frames');
const MP4 = path.join(OUT, arg('name', 'kicad_walkthrough') + '.mp4');
fs.mkdirSync(FR, { recursive: true });

function loadPlaywright() {
  const req = createRequire(import.meta.url);
  try { return req('playwright'); } catch { return req('playwright-core'); }
}

async function renderFrames() {
  const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const { chromium } = loadPlaywright();
  const win = process.platform === 'win32';
  const launchArgs = win
    ? ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  let browser;
  const channel = arg('channel', win ? 'msedge' : undefined);
  try { browser = await chromium.launch({ channel, headless: !flag('headed'), args: launchArgs }); }
  catch (e) { console.warn('navegador', channel, 'nao abriu, tentando o chromium do playwright:', e.message); browser = await chromium.launch({ headless: !flag('headed'), args: launchArgs }); }
  const page = await browser.newPage({ viewport: { width: Math.ceil(W * SS), height: Math.ceil(H * SS) }, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error') console.log('[page]', m.text()); });
  page.on('pageerror', e => console.log('[page error]', e.message));
  await page.goto(`${url}?render&w=${W}&h=${H}&ss=${SS}&fps=${FPS}`);
  await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 0, polling: 500 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
  const dur = await page.evaluate(() => window.__duration);
  const total = Math.round(dur * FPS);
  const from = +arg('from', 0), to = Math.min(+arg('to', total), total);
  console.log(`renderizando quadros ${from}..${to - 1} de ${total} (${W}x${H} @ ${FPS} fps, ss=${SS})`);
  const t0 = Date.now();
  for (let i = from; i < to; i++) {
    const f = path.join(FR, `f${String(i).padStart(5, '0')}.png`);
    if (fs.existsSync(f) && !flag('force')) continue;
    const b64 = await page.evaluate((i) => {
      window.__renderFrame(i);
      return document.getElementById('c').toDataURL('image/png').split(',')[1];
    }, i);
    fs.writeFileSync(f, Buffer.from(b64, 'base64'));
    const n = i - from + 1, el = (Date.now() - t0) / 1000;
    if (n % 10 === 0 || i === to - 1) process.stdout.write(`\r  quadro ${i + 1}/${to}  ${(el / n).toFixed(2)} s/quadro  restante ~${((to - i - 1) * el / n / 60).toFixed(1)} min   `);
  }
  console.log();
  await browser.close();
  await server.close();
  return total;
}

function encode(total) {
  return new Promise((res, rej) => {
    const ff = arg('ffmpeg', 'ffmpeg');
    const a = ['-y', '-framerate', String(FPS), '-i', path.join(FR, 'f%05d.png'), '-frames:v', String(total),
      '-vf', `scale=${W}:${H}:flags=lanczos,format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-profile:v', 'high', '-tune', 'film',
      '-r', String(FPS), '-movflags', '+faststart', MP4];
    console.log('ffmpeg', a.join(' '));
    const p = spawn(ff, a, { stdio: 'inherit' });
    p.on('exit', c => (c === 0 ? res() : rej(new Error('ffmpeg saiu com ' + c))));
  });
}

const total = flag('encode-only') ? Math.round(35 * FPS) : await renderFrames();
const have = fs.readdirSync(FR).filter(f => f.endsWith('.png')).length;
if (!flag('no-encode') && have >= total) { await encode(total); console.log('pronto:', MP4); }
else console.log(`${have}/${total} quadros prontos em ${FR}`);
