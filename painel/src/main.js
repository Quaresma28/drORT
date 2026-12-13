// drORT - Walkthrough do painel web: uma camera virtual passa por cada area do painel real,
// destaca a area e mostra, na coluna da direita, para que ela serve. Tudo e funcao de t (s).
import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import inter500 from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import inter600 from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';
import inter700 from '@fontsource/inter/files/inter-latin-700-normal.woff2?url';
import { drawPage, drawCursor, PAGE_W, PAGE_H } from './page.js';

// ------------------------------------------------------------ areas (coordenadas do print, 886 x 685)
const AREAS = [
  { name: 'Atitude em tempo real', rect: [5, 50, 292, 249], pt: [40, 102],
    desc: 'Roll, pitch e yaw estimados agora, o gráfico dos últimos 20 s e a velocidade angular pedida pelo controle ao lado da medida.' },
  { name: 'Comparação dos filtros', rect: [5, 249, 292, 428], pt: [62, 292],
    desc: 'Mahony e filtro complementar lado a lado. Aqui se escolhe qual deles estima a atitude e se ajustam os seus parâmetros.' },
  { name: 'Leituras da IMU', rect: [5, 437, 292, 566], pt: [110, 551],
    desc: 'Dados do MPU6500: acelerômetro e giroscópio, em contagens brutas e convertidos para g e °/s.' },
  { name: 'Loop de controle', rect: [5, 573, 292, 682], pt: [28, 618],
    desc: 'Mostra se o controle roda no ritmo certo: taxa de 200 Hz, intervalos, ciclos perdidos e falhas de leitura.' },
  { name: 'Motores: comandos', rect: [299, 50, 587, 314], pt: [380, 183],
    desc: 'Pareia o controle de PS4, escolhe voo na gimbal ou voo livre, liga cada eixo e inicia o retorno a 0°.' },
  { name: 'Motores: saídas', rect: [299, 314, 587, 518], pt: [352, 352],
    desc: 'Comando de M1 a M4 ao vivo e o desenho de qual lado precisa subir para nivelar.' },
  { name: 'Ensaio de ganhos', rect: [299, 526, 587, 594], pt: [470, 577],
    desc: 'Grava os dados durante um ensaio e exporta tudo em CSV para análise.' },
  { name: 'Ganhos de roll e pitch', rect: [594, 50, 882, 322], pt: [690, 102],
    desc: 'Kp de ângulo e Kp, Ki e Kd de taxa, por eixo. Os ganhos ficam salvos na flash e são carregados ao ligar.' },
  { name: 'Referência de nível', rect: [594, 330, 882, 615], pt: [672, 410],
    desc: 'Define o zero: salva o nível do chão, recalibra o giroscópio e corrige offsets do acelerômetro e ângulos.' },
];
const TITLE = 'Painel web do drORT';
const SUB = 'Telemetria, comandos e ajustes do drone em uma única página, ao vivo.';

// ------------------------------------------------------------ roteiro
const INTRO = 3.6, STEP = 4.3, MOVE = 1.0, OUTRO = 3.6, FADE_IN = 0.8, FADE_OUT = 1.0;
const OUT0 = INTRO + AREAS.length * STEP;            // inicio do retorno a visao geral
export const DURATION = OUT0 + OUTRO;
const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const ease = x => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, f) => a + (b - a) * f;

// ------------------------------------------------------------ enquadramento (pixels de 1920 x 1080)
const VW = 1280, VH = 1080;                           // area do painel; a coluna de texto fica a direita
const FULL = (() => { const s = Math.min((VW - 60) / PAGE_W, (VH - 60) / PAGE_H); return { s, cx: PAGE_W / 2, cy: PAGE_H / 2 }; })();
function viewFor(r) {
  const pad = 26, w = r[2] - r[0] + 2 * pad, h = r[3] - r[1] + 2 * pad;
  const s = Math.min(3.2, VW / w, VH / h);
  const vw = VW / s, vh = VH / s;
  let cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
  // nao mostra alem da borda da pagina quando da para evitar
  cx = vw < PAGE_W ? Math.max(vw / 2, Math.min(PAGE_W - vw / 2, cx)) : PAGE_W / 2;
  cy = vh < PAGE_H ? Math.max(vh / 2, Math.min(PAGE_H - vh / 2, cy)) : PAGE_H / 2;
  return { s, cx, cy };
}
const VIEWS = AREAS.map(a => viewFor(a.rect));

// passo atual: -1 = visao geral (inicio), 0..8 = areas, 9 = visao geral (fim)
function stepAt(t) {
  if (t < INTRO) return { k: -1, f: 1, since: t };
  if (t >= OUT0) return { k: AREAS.length, f: ease((t - OUT0) / (MOVE * 1.3)), since: t - OUT0 };
  const k = Math.floor((t - INTRO) / STEP), since = t - INTRO - k * STEP;
  return { k, f: ease(since / MOVE), since };
}
const viewOf = k => (k < 0 || k >= AREAS.length ? FULL : VIEWS[k]);
const rectOf = k => (k < 0 || k >= AREAS.length ? [0, 0, PAGE_W, PAGE_H] : AREAS[k].rect);

function frameAt(t) {
  const { k, f, since } = stepAt(t);
  const a = viewOf(k - 1), b = viewOf(k);
  // zoom em log para o movimento parecer uniforme
  const s = Math.exp(lerp(Math.log(a.s), Math.log(b.s), f));
  const view = { s, cx: lerp(a.cx, b.cx, f), cy: lerp(a.cy, b.cy, f) };
  const ra = rectOf(k - 1), rb = rectOf(k);
  const rect = ra.map((v, i) => lerp(v, rb[i], f));
  const spotA = k < 0 ? 0 : k >= AREAS.length ? 1 - f : (k === 0 ? f : 1);
  // cursor: vai ate o ponto de interesse da area e fica parado com um leve movimento
  const pa = k - 1 >= 0 && k - 1 < AREAS.length ? AREAS[k - 1].pt : [PAGE_W * 0.55, PAGE_H * 0.7];
  const pb = k >= 0 && k < AREAS.length ? AREAS[k].pt : pa;
  const cf = ease((since - 0.25) / 0.9);
  const cur = [lerp(pa[0], pb[0], cf) + 2.5 * Math.sin(t * 1.3), lerp(pa[1], pb[1], cf) + 1.8 * Math.sin(t * 1.7 + 1)];
  const curA = smooth((t - INTRO + 0.3) / 0.5) * (1 - smooth((t - OUT0) / 0.5));
  return { view, rect, spotA, cur, curA, k, since };
}

// ------------------------------------------------------------ desenho
const Q = new URLSearchParams(location.search);
const RENDER = Q.has('render');
const W = +(Q.get('w') || 1920), H = +(Q.get('h') || 1080), FPS = +(Q.get('fps') || 60);
const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
const g = canvas.getContext('2d');
const F = (w, px) => `${w} ${px}px Inter, "Segoe UI", sans-serif`;
const INK = a => `rgba(236,230,244,${a})`;
const LIME = a => `rgba(175,215,99,${a})`;

function wrap(text, maxW) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    const tryL = line ? line + ' ' + w : w;
    if (g.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL;
  }
  if (line) out.push(line);
  return out;
}

function draw(t) {
  const fr = frameAt(t);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#0d0a12'; g.fillRect(0, 0, W, H);
  g.setTransform(W / 1920, 0, 0, H / 1080, 0, 0);

  // ---- painel (camera virtual)
  const { s, cx, cy } = fr.view;
  const ox = VW / 2 - cx * s, oy = VH / 2 - cy * s;
  g.save();
  g.beginPath(); g.rect(0, 0, VW, VH); g.clip();
  g.translate(ox, oy); g.scale(s, s);
  // sombra suave da pagina
  g.save(); g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 40 / s; g.fillStyle = '#17121f'; g.fillRect(0, 0, PAGE_W, PAGE_H); g.restore();
  drawPage(g, { cursor: { pressTarget: null, press: 0 }, fields: FIELDS, outro: 0 }, t + 40);
  // destaque: escurece o resto e contorna a area atual
  if (fr.spotA > 0.001) {
    const [x0, y0, x1, y1] = fr.rect, m = 3;
    g.beginPath();
    g.rect(-2000, -2000, PAGE_W + 4000, PAGE_H + 4000);
    g.roundRect(x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m, 7);
    g.fillStyle = `rgba(9,6,13,${0.68 * fr.spotA})`; g.fill('evenodd');
    g.beginPath(); g.roundRect(x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m, 7);
    g.strokeStyle = LIME(0.9 * fr.spotA); g.lineWidth = 1.6 / s; g.stroke();
  }
  g.restore();
  drawCursor(g, ox + fr.cur[0] * s, oy + fr.cur[1] * s, 1.6, 0, fr.curA);

  // ---- coluna da direita: indice das areas, com a funcao da area atual
  g.fillStyle = INK(0.14); g.fillRect(VW, 0, 1, 1080);
  const X = VW + 64, MAXW = 1920 - X - 64;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.font = F(600, 38); g.fillStyle = INK(0.96); g.fillText(TITLE, X, 128);
  g.font = F(400, 21); g.fillStyle = INK(0.62);
  wrap(SUB, MAXW).forEach((l, i) => g.fillText(l, X, 168 + i * 30));
  g.fillStyle = INK(0.14); g.fillRect(X, 236, MAXW, 1);

  let y = 290;
  const outroAll = fr.k >= AREAS.length ? smooth((fr.since - 0.3) / 0.8) : 0;
  AREAS.forEach((a, i) => {
    // quanto este item esta "aberto" (0..1)
    let open = 0;
    if (fr.k === i) open = smooth(fr.since / 0.7);
    else if (fr.k === i + 1) open = 1 - smooth(fr.since / 0.7);
    const done = fr.k > i;
    const nameA = lerp(lerp(done ? 0.62 : 0.4, 1, open), 0.85, outroAll);
    g.font = F(500, 19); g.fillStyle = open > 0.5 ? LIME(nameA) : INK(nameA * 0.8);
    g.fillText(String(i + 1).padStart(2, '0'), X, y);
    g.font = F(open > 0.5 ? 600 : 500, 25); g.fillStyle = open > 0.5 ? LIME(nameA) : INK(nameA);
    g.fillText(a.name, X + 44, y);
    y += 46;
    if (open > 0.001) {
      g.font = F(400, 21);
      const lines = wrap(a.desc, MAXW - 44);
      const hgt = lines.length * 30 + 14;
      g.save(); g.beginPath(); g.rect(X, y - 26, MAXW, hgt * open); g.clip();
      g.fillStyle = INK(0.82 * open);
      lines.forEach((l, j) => g.fillText(l, X + 44, y - 4 + j * 30));
      g.restore();
      y += hgt * open;
    }
  });

  // fade de entrada e saida
  const fade = Math.min(smooth(t / FADE_IN), 1 - smooth((t - (DURATION - FADE_OUT)) / FADE_OUT));
  if (fade < 1) { g.fillStyle = `rgba(0,0,0,${1 - fade})`; g.fillRect(0, 0, 1920, 1080); }
}

const FIELDS = {};
for (const [k, v] of Object.entries({ ka: '0.800000012', kr: '1', ki: '0', kd: '0' }))
  FIELDS[k] = { text: v, value: k === 'ka' ? 0.8 : k === 'kr' ? 1 : 0, focus: false, select: false, caret: false };

// ------------------------------------------------------------ inicio: render (quadro a quadro) ou preview
async function boot() {
  for (const [w, url] of [[400, inter400], [500, inter500], [600, inter600], [700, inter700]]) {
    const ff = new FontFace('Inter', `url(${url})`, { weight: String(w) });
    await ff.load(); document.fonts.add(ff);
  }
  if (RENDER) {
    document.body.classList.add('render');
    window.__renderFrame = (i) => { draw(i / FPS); return true; };
    window.__duration = DURATION;
    window.__ready = true;
    return;
  }
  const fit = () => {
    let w = innerWidth, h = innerWidth * H / W;
    if (h > innerHeight) { h = innerHeight; w = h * W / H; }
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  };
  fit(); addEventListener('resize', fit);
  const ui = document.getElementById('ui'), play = document.getElementById('play');
  const slider = document.getElementById('time'), label = document.getElementById('label');
  slider.max = DURATION;
  let t = +(Q.get('t') || 0), playing = true, last = performance.now();
  play.onclick = () => { playing = !playing; play.textContent = playing ? '❚❚' : '▶'; };
  slider.oninput = () => { t = +slider.value; };
  addEventListener('keydown', e => {
    if (e.code === 'Space') { play.click(); e.preventDefault(); }
    if (e.key === 'h') ui.classList.toggle('hidden');
    if (e.key === 'ArrowRight') t = Math.min(DURATION, t + 1 / FPS);
    if (e.key === 'ArrowLeft') t = Math.max(0, t - 1 / FPS);
  });
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) { t += dt; if (t > DURATION) t = 0; }
    draw(t);
    slider.value = t; label.textContent = t.toFixed(2) + ' s';
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
boot().catch(e => { window.__error = String(e && e.stack || e); console.error(e); });
