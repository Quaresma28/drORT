// Composicao 2D por quadro: painel web real (esquerda, com cursor), rotulos sobre o drone e grafico (embaixo, a direita).
// Pensado em 1920x1080 e escalado. Fora do painel: uma familia de fonte (Inter) e tres cores (claro, verde-limao do
// painel para o teste atual, roxo do drORT nos detalhes).
import { TESTS, SIM_T, TH0, DIST_T, RUNS, SAMPLE_HZ, smooth } from './timeline.js';
import { drawPage, drawCursor, PAGE_W, PAGE_H } from './page.js';

export const LAYOUT = { panelW: 1040, splitY: 640 };
const INK = (a) => `rgba(236,234,242,${a})`;
const LIME = (a) => `rgba(175,215,99,${a})`;
const BG = '#120e18';
const F = (w, px) => `${w} ${px}px Inter, "Segoe UI", sans-serif`;
const num = (v, d) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d).replace('.', ',');

// vista do painel: comeca mostrando a pagina inteira e aproxima nas colunas "Motores" e "Ganhos"
function pageView(z) {
  const PW = LAYOUT.panelW;
  const s0 = PW / PAGE_W, x0 = 0, y0 = (1080 - PAGE_H * s0) / 2;
  const s1 = PW / (PAGE_W - 296), x1 = -296 * s1, y1 = -6 * s1;
  return { s: s0 + (s1 - s0) * z, x: x0 + (x1 - x0) * z, y: y0 + (y1 - y0) * z };
}

export function makeUI(canvas) {
  const g = canvas.getContext('2d');
  return function draw(st, t, fade) {
    const sc = canvas.width / 1920;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(sc, 0, 0, sc, 0, 0);
    const { panelW: PW, splitY: SY } = LAYOUT;

    // painel web
    g.save();
    g.beginPath(); g.rect(0, 0, PW, 1080); g.clip();
    g.fillStyle = '#17121f'; g.fillRect(0, 0, PW, 1080);
    const v = pageView(st.pageZoom);
    g.translate(v.x, v.y); g.scale(v.s, v.s);
    drawPage(g, st, t);
    g.restore();
    // cursor
    const c = st.cursor;
    g.save(); g.beginPath(); g.rect(0, 0, PW, 1080); g.clip();
    drawCursor(g, v.x + c.x * v.s, v.y + c.y * v.s, 1.55, c.press, c.visible);
    g.restore();

    // grafico (fundo escuro) e linhas finas de divisao
    g.fillStyle = BG; g.fillRect(PW, SY, 1920 - PW, 1080 - SY);
    // sombra suave no alto da area do drone, so para o texto ler bem sobre o ceu (sem caixa)
    const sh = g.createLinearGradient(0, 0, 0, 250);
    sh.addColorStop(0, 'rgba(8,6,12,0.6)'); sh.addColorStop(1, 'rgba(8,6,12,0)');
    g.fillStyle = sh; g.fillRect(PW + 1, 0, 1920 - PW, 250);
    g.fillStyle = INK(0.18); g.fillRect(PW, 0, 1, 1080); g.fillRect(PW, SY, 1920 - PW, 1);

    graph(g, st);
    labels(g, st);

    // fade de entrada/saida nas areas 2D (a parte 3D tem o fade proprio)
    if (fade < 1) {
      g.fillStyle = `rgba(0,0,0,${1 - fade})`;
      g.fillRect(0, 0, PW + 1, 1080); g.fillRect(PW, SY, 1920 - PW, 1080 - SY);
      g.fillStyle = `rgba(0,0,0,${(1 - fade) * 0.0})`;
    }
  };
}

function mixRaw(A, B, f, a) {
  const pa = A(1).match(/[\d.]+/g).map(Number), pb = B(1).match(/[\d.]+/g).map(Number);
  const c = [0, 1, 2].map(i => Math.round(pa[i] + (pb[i] - pa[i]) * f));
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

// ------------------------------------------------------------ grafico
const GX0 = 1150, GX1 = 1872, GY0 = 700, GY1 = 1000, YMIN = -15, YMAX = 22;
const gx = t => GX0 + (GX1 - GX0) * t / SIM_T;
const gy = v => GY1 - (GY1 - GY0) * (v - YMIN) / (YMAX - YMIN);

function curve(g, k, upTo) {
  const th = RUNS[k].th, n = Math.min(th.length - 1, Math.floor(upTo * SAMPLE_HZ));
  g.beginPath();
  for (let i = 0; i <= n; i += 3) {
    const v = Math.max(YMIN - 2, Math.min(YMAX + 2, th[i]));
    if (i === 0) g.moveTo(gx(i / SAMPLE_HZ), gy(v)); else g.lineTo(gx(i / SAMPLE_HZ), gy(v));
  }
  const vEnd = Math.max(YMIN - 2, Math.min(YMAX + 2, th[n]));
  g.lineTo(gx(n / SAMPLE_HZ), gy(vEnd));
  g.stroke();
  return [gx(n / SAMPLE_HZ), gy(vEnd)];
}

function graph(g, st) {
  const a = st.intro;
  g.save();
  g.textBaseline = 'middle'; g.font = F(400, 15); g.textAlign = 'right';
  for (const v of [-10, 10, 20]) {
    g.fillStyle = INK(0.07 * a); g.fillRect(GX0, gy(v), GX1 - GX0, 1);
    g.fillStyle = INK(0.45 * a); g.fillText(`${num(v, 0)}°`, GX0 - 12, gy(v));
  }
  g.fillStyle = INK(0.8 * a); g.fillRect(GX0, gy(0) - 1, GX1 - GX0, 2);
  g.fillStyle = INK(0.9 * a); g.font = F(500, 15); g.fillText('0° alvo', GX0 - 12, gy(0));
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = F(400, 15);
  for (let s = 0; s <= SIM_T; s++) {
    g.fillStyle = INK(0.12 * a); g.fillRect(gx(s), GY1 + 2, 1, 6);
    g.fillStyle = INK(0.45 * a); g.fillText(String(s), gx(s), GY1 + 28);
  }
  g.textAlign = 'left'; g.fillStyle = INK(0.6 * a); g.font = F(500, 17);
  g.fillText('Ângulo de roll (°)', GX0 - 70, 676);
  g.textAlign = 'right'; g.fillText('tempo do teste (s)', GX1, 1058);
  g.textAlign = 'left'; g.fillStyle = INK(0.42 * a); g.font = F(400, 15);
  g.fillText('valores ilustrativos da simulação', GX0 - 70, 1058);

  if (st.distMark > 0.01) {
    const x = gx(DIST_T);
    g.strokeStyle = INK(0.4 * st.distMark); g.lineWidth = 1.5; g.setLineDash([6, 6]);
    g.beginPath(); g.moveTo(x, GY0 - 6); g.lineTo(x, GY1); g.stroke(); g.setLineDash([]);
    g.fillStyle = INK(0.62 * st.distMark); g.font = F(400, 15); g.textAlign = 'left';
    g.fillText('perturbação constante', x + 10, GY0 + 4);
  }

  g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); g.rect(GX0 - 2, GY0 - 16, GX1 - GX0 + 14, GY1 - GY0 + 20); g.clip();
  for (let k = 0; k < st.test; k++) {
    const last = k === st.test - 1;
    const f = last ? st.curveFade : 1;
    g.lineWidth = 3 - f;
    g.strokeStyle = last && f < 1 ? mixRaw(LIME, INK, f, 0.95 - 0.73 * f) : INK(0.22);
    curve(g, k, SIM_T);
  }
  if (st.tau >= 0 && st.k >= 0) {
    g.lineWidth = 3; g.strokeStyle = LIME(0.98);
    const [x, y] = curve(g, st.k, st.tau);
    g.fillStyle = LIME(1); g.beginPath(); g.arc(x, y, 5.5, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

// ------------------------------------------------------------ rotulos em cima do drone
function wrap(g, text, maxW) {
  const words = text.split(' '), lines = [];
  let cur = '';
  for (const w of words) { const tryS = cur ? cur + ' ' + w : w; if (g.measureText(tryS).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tryS; }
  if (cur) lines.push(cur);
  return lines;
}
function labels(g, st) {
  const X = LAYOUT.panelW + 52, MAXW = 1920 - X - 48;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const T = TESTS[st.test];
  const keep = 1 - st.outro;
  if (st.labelA > 0.01 && keep > 0.01) {
    g.fillStyle = INK(st.labelA * keep); g.font = F(500, 40); g.fillText(T.label, X, 84);
  }
  if (st.lineA > 0.01 && keep > 0.01) {
    g.font = F(400, 24); g.fillStyle = INK(0.8 * st.lineA * keep);
    wrap(g, T.line, MAXW).forEach((l, i) => g.fillText(l, X, 124 + i * 32));
  }
  if (st.outro > 0.01) {
    const o = st.outro, fin = TESTS[TESTS.length - 1].gains;
    g.fillStyle = INK(o); g.font = F(500, 36);
    g.fillText('Ganhos que estabilizam o drone', X, 80);
    g.font = F(500, 26); g.fillStyle = LIME(o);
    g.fillText(`Kp de ângulo ${num(fin.ka, 1)} · Kp de taxa ${num(fin.kr, 1)}`, X, 122);
    g.fillText(`Ki de taxa ${num(fin.ki, 1)} · Kd de taxa ${num(fin.kd, 2)}`, X, 156);
    g.font = F(400, 19); g.fillStyle = INK(0.62 * o);
    wrap(g, 'Valores ilustrativos desta simulação. Os ganhos reais do drORT serão definidos nos ensaios na gimbal.', MAXW)
      .forEach((l, i) => g.fillText(l, X, 192 + i * 26));
  }
}
